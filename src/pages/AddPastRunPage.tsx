import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { C, F, screenPad, btnVolt } from '../shared/ds'
import { useUnits } from '../shared/hooks/useUnits'
import { hapticLight, hapticMedium } from '../shared/utils/haptics'
import { apiErrorMessage } from '../shared/utils/fetchClient'
import { seriesApi } from '../features/series/api'
import { SeriesDetail } from '../features/series/types'
import { fmtDuration, parseClock, splitCountFor } from '../features/series/format'
import { forgetSplitRecords } from '../features/series/hooks/useSplitRecords'
import { KM, MILE } from '../features/spectator/utils/splits'

const PRESETS = [
  { label: '5K',       meters: 5000 },
  { label: '10K',      meters: 10000 },
  { label: 'Half',     meters: 21097.5 },
  { label: 'Marathon', meters: 42195 },
]

const todayInput = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// A run done without RunScope, from a watch's splits or a chip time. It counts
// toward the event's history and gold splits; there's just no map or replay.
export const AddPastRunPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { useMetric } = useUnits()
  const [series, setSeries] = useState<SeriesDetail | null>(null)

  const [date, setDate]         = useState(todayInput())
  const [preset, setPreset]     = useState<number | 'custom' | null>(null)
  const [custom, setCustom]     = useState('')
  const [mode, setMode]         = useState<'splits' | 'finish'>('splits')
  const [metricSplits, setMetricSplits] = useState(useMetric)
  const [splitText, setSplitText] = useState<string[]>([])
  const [finishText, setFinishText] = useState('')
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState<string | null>(null)

  // Starts on the distance this event is usually run at
  useEffect(() => {
    if (!id) return
    seriesApi.get(id).then((s) => {
      setSeries(s)
      const last = s.runs.find((r) => r.distanceMeters)?.distanceMeters
      if (!last) return
      const match = PRESETS.findIndex((p) => Math.abs(p.meters - last) <= p.meters * 0.01)
      if (match >= 0) setPreset(match)
      else { setPreset('custom'); setCustom((last / (useMetric ? KM : MILE)).toFixed(2)) }
    }).catch(() => navigate('/series', { replace: true }))
  }, [id, navigate, useMetric])

  const customUnit = useMetric ? KM : MILE
  const meters = preset === 'custom'
    ? (Number(custom) > 0 ? Number(custom) * customUnit : 0)
    : preset !== null ? PRESETS[preset].meters : 0

  const unitMeters = metricSplits ? KM : MILE
  const count      = splitCountFor(meters, unitMeters)
  const suffix     = metricSplits ? 'km' : 'mi'

  // Keeps what's been typed when the split count changes
  useEffect(() => {
    setSplitText((prev) => Array.from({ length: Math.min(count, 200) }, (_, i) => prev[i] ?? ''))
  }, [count])

  const splitSeconds = useMemo(() => splitText.map(parseClock), [splitText])
  const splitsDone   = count > 0 && splitSeconds.length === count && splitSeconds.every((s) => s !== null)
  const splitsTotal  = splitSeconds.reduce<number>((sum, s) => sum + (s ?? 0), 0)
  const finish       = parseClock(finishText)

  const canSave = !saving && meters > 0 && !!date && (mode === 'splits' ? splitsDone : finish !== null)

  const save = async () => {
    if (!canSave || !id) return
    hapticMedium()
    setSaving(true)
    setError(null)
    try {
      const created = await seriesApi.addRun(id, {
        // Midday, so the date reads the same in any timezone
        date:           new Date(`${date}T12:00:00`).toISOString(),
        distanceMeters: meters,
        unit:           metricSplits ? 'Kilometer' : 'Mile',
        splitSeconds:   mode === 'splits' ? (splitSeconds as number[]) : null,
        finishSeconds:  mode === 'finish' ? finish : null,
      })
      forgetSplitRecords()
      navigate(`/runs/${created.id}`, { replace: true })
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't add this run. Try again."))
      setSaving(false)
    }
  }

  const label = (i: number) => {
    const isLast  = i === count - 1
    const leftover = meters - Math.floor(meters / unitMeters + 1e-9) * unitMeters
    return isLast && leftover >= 30 && leftover < unitMeters - 1e-6
      ? `${(meters / unitMeters).toFixed(1)} ${suffix}`
      : `${metricSplits ? 'Km' : 'Mile'} ${i + 1}`
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', backgroundColor: C.base }}>
      {/* Back row */}
      <div style={{ padding: `16px ${screenPad}px 0` }}>
        <button
          onClick={() => { hapticLight(); navigate(`/series/${id}`) }}
          style={{ background: 'none', border: 'none', color: C.textSecondary, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: F.ui, fontSize: 14, padding: '4px 0' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{series?.name ?? 'Event'}</span>
        </button>
      </div>

      <div style={{ padding: `14px ${screenPad}px 0` }}>
        <h1 style={{ fontFamily: F.display, fontSize: 24, fontWeight: 700, letterSpacing: '-.02em', color: C.textPrimary, margin: 0 }}>
          Add past run
        </h1>
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '6px 0 0', lineHeight: 1.5 }}>
          From a running watch or a chip time. It counts toward your history and gold splits here, it just won't have a map or replay.
        </p>
      </div>

      {/* Date */}
      <Section title="Date">
        <input
          type="date"
          value={date}
          max={todayInput()}
          onChange={(e) => setDate(e.target.value)}
          style={{ ...field, colorScheme: 'dark' }}
        />
      </Section>

      {/* Distance */}
      <Section title="Distance">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map((p, i) => (
            <Chip key={p.label} on={preset === i} onClick={() => setPreset(i)}>{p.label}</Chip>
          ))}
          <Chip on={preset === 'custom'} onClick={() => setPreset('custom')}>Custom</Chip>
        </div>
        {preset === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/[^\d.]/g, ''))}
              inputMode="decimal"
              placeholder="0.00"
              style={{ ...field, flex: 1 }}
            />
            <span style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textSecondary }}>{useMetric ? 'km' : 'mi'}</span>
          </div>
        )}
      </Section>

      {/* Times */}
      <Section title="Times">
        <Segmented
          options={[{ value: 'splits', label: 'Splits' }, { value: 'finish', label: 'Finish time only' }]}
          value={mode}
          onChange={(v) => setMode(v as 'splits' | 'finish')}
        />

        {mode === 'finish' ? (
          <div style={{ marginTop: 12 }}>
            <TimeInput value={finishText} onChange={setFinishText} placeholder="h:mm:ss" />
            <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textTertiary, margin: '8px 0 0', lineHeight: 1.45 }}>
              Without splits this run can't set a gold split, but it still counts for your best time.
            </p>
          </div>
        ) : meters <= 0 ? (
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '12px 0 0' }}>Pick a distance first.</p>
        ) : (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary }}>Split every</span>
              <Segmented
                small
                options={[{ value: 'mi', label: '1 mi' }, { value: 'km', label: '1 km' }]}
                value={metricSplits ? 'km' : 'mi'}
                onChange={(v) => setMetricSplits(v === 'km')}
              />
            </div>
            <div style={{ background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16, overflow: 'hidden' }}>
              {splitText.map((text, i) => {
                const bad = text.trim() !== '' && splitSeconds[i] === null
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px 8px 16px', borderTop: i === 0 ? 'none' : `1px solid ${C.hairline}` }}>
                    <span style={{ flex: 1, fontFamily: F.mono, fontSize: 13, color: C.textSecondary }}>{label(i)}</span>
                    <TimeInput
                      compact
                      bad={bad}
                      value={text}
                      placeholder="m:ss"
                      onChange={(v) => setSplitText((prev) => prev.map((p, j) => (j === i ? v : p)))}
                    />
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 4px 0' }}>
              <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary }}>Finish</span>
              <span style={{ fontFamily: F.display, fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: splitsDone ? C.volt : C.textTertiary }}>
                {splitsTotal > 0 ? fmtDuration(splitsTotal) : '--'}
              </span>
            </div>
          </div>
        )}
      </Section>

      {/* Save */}
      <div style={{ padding: `22px ${screenPad}px 28px` }}>
        {error && <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: '0 0 10px', textAlign: 'center' }}>{error}</p>}
        <button
          onClick={save}
          disabled={!canSave}
          style={{ ...btnVolt, background: canSave ? C.volt : C.elevated, color: canSave ? C.base : C.textTertiary, cursor: canSave ? 'pointer' : 'default' }}
        >
          {saving ? 'Adding...' : 'Add run'}
        </button>
      </div>
    </div>
  )
}

const field: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 14,
  border: `1px solid ${C.hairline}`, background: C.surface, outline: 'none',
  fontFamily: F.ui, fontSize: 15, color: C.textPrimary,
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ padding: `20px ${screenPad}px 0` }}>
    <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 10px' }}>
      {title}
    </p>
    {children}
  </div>
)

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    onClick={() => { if (!on) { hapticLight(); onClick() } }}
    style={{
      padding: '9px 15px', borderRadius: 100, cursor: 'pointer',
      border: `1px solid ${on ? 'rgba(200,249,78,0.35)' : C.hairline}`,
      background: on ? C.voltSoft : C.surface, color: on ? C.volt : C.textPrimary,
      fontFamily: F.ui, fontSize: 13, fontWeight: 700,
    }}
  >
    {children}
  </button>
)

const Segmented = ({ options, value, onChange, small }: {
  options:  { value: string; label: string }[]
  value:    string
  onChange: (value: string) => void
  small?:   boolean
}) => (
  <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: C.surface, border: `1px solid ${C.hairline}`, width: small ? 'auto' : '100%', boxSizing: 'border-box' }}>
    {options.map((o) => {
      const on = o.value === value
      return (
        <button
          key={o.value}
          onClick={() => { if (!on) { hapticLight(); onChange(o.value) } }}
          style={{
            flex: small ? undefined : 1, padding: small ? '6px 12px' : '9px 10px', borderRadius: 9, border: 'none', cursor: 'pointer',
            background: on ? C.elevated : 'transparent', color: on ? C.textPrimary : C.textTertiary,
            fontFamily: F.ui, fontSize: small ? 12 : 13, fontWeight: 700,
          }}
        >
          {o.label}
        </button>
      )
    })}
  </div>
)

// Takes digits or a clock; tidies to m:ss once they move on
const TimeInput = ({ value, onChange, placeholder, compact, bad }: {
  value:       string
  onChange:    (value: string) => void
  placeholder: string
  compact?:    boolean
  bad?:        boolean
}) => (
  <input
    value={value}
    onChange={(e) => onChange(e.target.value.replace(/[^\d:]/g, ''))}
    onBlur={() => { const s = parseClock(value); if (s !== null) onChange(fmtDuration(s)) }}
    inputMode="numeric"
    placeholder={placeholder}
    style={{
      ...field,
      width:      compact ? 96 : '100%',
      padding:    compact ? '9px 12px' : '13px 14px',
      textAlign:  compact ? 'right' : 'left',
      fontFamily: F.display,
      fontVariantNumeric: 'tabular-nums',
      fontWeight: 600,
      background: compact ? C.elevated : C.surface,
      border:     `1px solid ${bad ? 'rgba(255,82,71,.5)' : C.hairline}`,
    }}
  />
)
