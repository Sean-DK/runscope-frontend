import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { StatCard } from '../shared/components/StatCard'
import { C, F, screenPad, btnVolt } from '../shared/ds'
import { useUnits } from '../shared/hooks/useUnits'
import { hapticLight } from '../shared/utils/haptics'
import { seriesApi } from '../features/series/api'
import { SeriesSummary } from '../features/series/types'
import { eventTypeLabel, fmtDuration, fmtRunDate } from '../features/series/format'
import { EventSheet } from '../features/series/components/EventSheet'

const MILE = 1609.344
const KM   = 1000

// The Events tab: every event the runner keeps coming back to, most recent first
export const SeriesListPage = () => {
  const navigate = useNavigate()
  const { useMetric } = useUnits()
  const [series, setSeries]   = useState<SeriesSummary[] | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    seriesApi.list().then(setSeries).catch(() => setSeries([]))
  }, [])

  const runCount = series?.reduce((sum, s) => sum + s.runCount, 0) ?? null
  const meters   = series?.reduce((sum, s) => sum + s.totalDistanceMeters, 0) ?? null
  const distance = meters === null ? null : Number((meters / (useMetric ? KM : MILE)).toFixed(2))

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: C.base, overflow: 'hidden', minHeight: 0 }}>

      {/* Header */}
      <div style={{ padding: `20px ${screenPad}px 16px`, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontFamily: F.display, fontSize: 28, fontWeight: 700, letterSpacing: '-.02em', color: C.textPrimary, margin: 0 }}>
          Events
        </h1>
        <button
          onClick={() => { hapticLight(); setCreating(true) }}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 100,
            border: `1px solid ${C.hairline}`, background: C.surface, color: C.textPrimary,
            fontFamily: F.ui, fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={C.volt} strokeWidth="2.8" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New
        </button>
      </div>

      {/* Stat cards */}
      <div style={{ padding: `0 ${screenPad}px 20px`, flexShrink: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <StatCard label="Runs" value={runCount} icon={<ShoeIcon />} onClick={() => {}} />
          <StatCard label={useMetric ? 'kilometers run' : 'miles run'} value={distance} icon={<MeasureIcon />} onClick={() => {}} />
        </div>
      </div>

      {/* List */}
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
        {series === null ? (
          <div style={centerStyle}>
            <p style={{ fontFamily: F.ui, color: C.textSecondary }}>Loading events...</p>
          </div>
        ) : series.length === 0 ? (
          <div style={{ ...centerStyle, gap: 16 }}>
            <p style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary, margin: 0 }}>No events yet.</p>
            <button onClick={() => { hapticLight(); navigate('/routes') }} style={{ ...btnVolt, width: 'auto', padding: '12px 24px' }}>
              Start your first run
            </button>
          </div>
        ) : (
          <div style={{ padding: `0 ${screenPad}px 24px` }}>
            {series.map((s, i) => (
              <SeriesRow
                key={s.id}
                series={s}
                isLast={i === series.length - 1}
                useMetric={useMetric}
                onClick={() => { hapticLight(); navigate(`/series/${s.id}`) }}
              />
            ))}
          </div>
        )}
      </div>

      {creating && (
        <EventSheet
          title="New event"
          confirmLabel="Create event"
          onClose={() => setCreating(false)}
          onSave={async (fields) => {
            const created = await seriesApi.create(fields)
            navigate(`/series/${created.id}`)
          }}
        />
      )}
    </div>
  )
}

const SeriesRow = ({ series, isLast, useMetric, onClick }: { series: SeriesSummary; isLast: boolean; useMetric: boolean; onClick: () => void }) => (
  <div
    onClick={onClick}
    style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      padding: '14px 0', borderBottom: isLast ? 'none' : `1px solid ${C.hairline}`, cursor: 'pointer',
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: F.ui, fontSize: 15, fontWeight: 600, color: C.textPrimary, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {series.name}
      </div>
      <span style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary }}>
        {eventTypeLabel(series.type, series.customDistanceMeters, useMetric)} · {series.runCount} {series.runCount === 1 ? 'run' : 'runs'}
        {series.lastRunAt ? ` · last ${fmtRunDate(series.lastRunAt)}` : ''}
      </span>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
      {series.bestSeconds !== null && (
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: F.display, fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.textPrimary }}>
            {fmtDuration(series.bestSeconds)}
          </div>
          <div style={{ fontFamily: F.ui, fontSize: 11, color: C.textSecondary, marginTop: 2 }}>best</div>
        </div>
      )}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.textTertiary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </div>
  </div>
)

const centerStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 24px',
}

const ShoeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 10.42 4.8-5.07"/>
    <path d="M19 18h3"/>
    <path d="M9.5 22 21.414 9.415A2 2 0 0 0 21.2 6.4l-5.61-4.208A1 1 0 0 0 14 3v2a2 2 0 0 1-1.394 1.906L8.677 8.053A1 1 0 0 0 8 9c-.155 6.393-2.082 9-4 9a2 2 0 0 0 0 4h14"/>
  </svg>
)

const MeasureIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 15v-3"/>
    <path d="M14 15v-3"/>
    <path d="M18 15v-3"/>
    <path d="M2 8V4"/>
    <path d="M22 6H2"/>
    <path d="M22 8V4"/>
    <path d="M6 15v-3"/>
    <rect x="2" y="12" width="20" height="8" rx="2"/>
  </svg>
)
