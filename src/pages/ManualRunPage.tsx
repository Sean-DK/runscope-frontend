import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { C, F, screenPad } from '../shared/ds'
import { useUnits } from '../shared/hooks/useUnits'
import { hapticLight, hapticMedium } from '../shared/utils/haptics'
import { ConfirmModal } from '../shared/components/ConfirmModal'
import { seriesApi } from '../features/series/api'
import { ManualRun, StoredSplit } from '../features/series/types'
import { fmtDistance, fmtDuration } from '../features/series/format'
import { forgetSplitRecords, recordFor, useSplitRecords } from '../features/series/hooks/useSplitRecords'
import { EventChip } from '../features/series/components/EventChip'
import { MoveRunSheet } from '../features/series/components/MoveRunSheet'
import { SplitsList } from '../features/spectator/components/SplitsList'
import { Split, flaggedSplitIndexes, goldSplitIndexes, splitUnitMeters } from '../features/spectator/utils/splits'
import { SplitFlagHint, SplitFlagSheet } from '../features/series/components/SplitFlagSheet'

// Stored splits in the shape the split list draws
const toSplits = (stored: StoredSplit[], unitMeters: number): Split[] => {
  let start = 0
  return stored.map((s) => {
    const split: Split = {
      index:              s.index,
      startDistance:      start,
      endDistance:        start + s.distanceMeters,
      distance:           s.distanceMeters,
      seconds:            s.seconds,
      trackedSeconds:     s.seconds,
      paceSecondsPerUnit: s.distanceMeters > 0 ? s.seconds / (s.distanceMeters / unitMeters) : null,
      state:              s.isFull ? 'complete' : 'final',
    }
    start += s.distanceMeters
    return split
  })
}

// A run added by hand: its times and splits, no map or replay
export const ManualRunPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { useMetric } = useUnits()
  const [run, setRun]           = useState<ManualRun | null>(null)
  const [error, setError]       = useState(false)
  const [moving, setMoving]     = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!id) return
    seriesApi.getManualRun(id).then(setRun).catch(() => setError(true))
  }, [id])

  const unitMeters = splitUnitMeters(useMetric)
  const splits     = useMemo(
    () => run ? toSplits(useMetric ? run.splits.kilometer : run.splits.mile, unitMeters) : [],
    [run, useMetric, unitMeters],
  )
  const [recordsVersion, setRecordsVersion] = useState(0)
  const [tapped, setTapped] = useState<Split | null>(null)
  const records = useSplitRecords(run?.id, recordsVersion)
  const golds   = useMemo(() => goldSplitIndexes(splits, recordFor(records, useMetric), records?.flags), [splits, records, useMetric])
  const flagged = useMemo(() => flaggedSplitIndexes(splits, records?.flags), [splits, records])

  if (error) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.textSecondary }}>Run not found.</p>
      </div>
    )
  }
  if (!run) {
    return <div style={centerStyle}><p style={{ fontFamily: F.ui, color: C.textSecondary }}>Loading run...</p></div>
  }

  const date = new Date(run.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const pace = run.finishSeconds !== null && run.distanceMeters > 0
    ? fmtDuration(run.finishSeconds / (run.distanceMeters / unitMeters)) + (useMetric ? ' /km' : ' /mi')
    : '--'

  return (
    <div style={{ flex: 1, overflowY: 'auto', backgroundColor: C.base }}>
      {/* Back row */}
      <div style={{ padding: `16px ${screenPad}px 0` }}>
        <button
          onClick={() => { hapticLight(); navigate(`/series/${run.seriesId}`) }}
          style={{ background: 'none', border: 'none', color: C.textSecondary, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: F.ui, fontSize: 14, padding: '4px 0' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{run.seriesName}</span>
        </button>
      </div>

      {/* Name + date */}
      <div style={{ padding: `14px ${screenPad}px 0` }}>
        <h1 style={{ fontFamily: F.display, fontSize: 22, fontWeight: 700, letterSpacing: '-.02em', color: C.textPrimary, margin: 0 }}>
          {run.seriesName}
        </h1>
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '6px 0 0' }}>
          {date} · Added manually
        </p>
        <EventChip name={run.seriesName} onMove={() => setMoving(true)} />
      </div>

      {/* Finish time */}
      {run.finishSeconds !== null && (
        <div style={{ margin: `16px ${screenPad}px 0`, padding: '20px 22px', background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 18 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 6px' }}>
            Finish time
          </p>
          <div style={{ fontFamily: F.display, fontSize: 50, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.volt, letterSpacing: '-.02em', lineHeight: 1 }}>
            {fmtDuration(run.finishSeconds)}
          </div>
        </div>
      )}

      {/* Stat strip */}
      <div style={{ display: 'flex', margin: `12px ${screenPad}px 0`, background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16, overflow: 'hidden' }}>
        <StatCell label="Distance" value={fmtDistance(run.distanceMeters, useMetric)} />
        <div style={{ width: 1, background: C.hairline }} />
        <StatCell label="Avg pace" value={pace} />
      </div>

      {/* Splits */}
      {splits.length > 0 && (
        <div style={{ margin: `16px ${screenPad}px 0`, padding: '14px 16px 16px', background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16 }}>
          <SplitsList
            splits={splits}
            useMetric={useMetric}
            unitMeters={unitMeters}
            golds={golds}
            flagged={flagged}
            onSplitTap={(split) => { hapticLight(); setTapped(split) }}
          />
          <SplitFlagHint />
        </div>
      )}

      {/* Delete */}
      <div style={{ padding: `22px ${screenPad}px 28px` }}>
        <button
          onClick={() => { hapticLight(); setDeleting(true) }}
          style={{
            width: '100%', padding: '14px', borderRadius: 16, border: '1px solid rgba(255,82,71,.25)',
            background: 'rgba(255,82,71,.08)', color: C.red, fontFamily: F.ui, fontSize: 15, fontWeight: 700, cursor: 'pointer',
          }}
        >
          Delete run
        </button>
      </div>

      {moving && (
        <MoveRunSheet
          runId={run.id}
          currentId={run.seriesId}
          onClose={() => setMoving(false)}
          onMoved={(to) => { setMoving(false); setRun({ ...run, ...to }) }}
        />
      )}

      {tapped && (
        <SplitFlagSheet
          runId={run.id}
          split={tapped}
          flagged={flagged.has(tapped.index)}
          unitMeters={unitMeters}
          useMetric={useMetric}
          onClose={() => setTapped(null)}
          onChanged={() => setRecordsVersion((v) => v + 1)}
        />
      )}

      {deleting && (
        <ConfirmModal
          title="Delete this run?"
          message={`It'll be removed from ${run.seriesName}, along with its splits.`}
          confirmLabel="Delete run"
          destructive
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            hapticMedium()
            await seriesApi.deleteRun(run.id).catch(() => {})
            forgetSplitRecords()
            navigate(`/series/${run.seriesId}`, { replace: true })
          }}
        />
      )}
    </div>
  )
}

const StatCell = ({ label, value }: { label: string; value: string }) => (
  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 8px', gap: 4 }}>
    <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary }}>
      {label}
    </span>
    <span style={{ fontFamily: F.display, fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: value === '--' ? C.textTertiary : C.textPrimary }}>
      {value}
    </span>
  </div>
)

const centerStyle: React.CSSProperties = {
  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 24px',
}
