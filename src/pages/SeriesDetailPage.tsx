import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { C, F, screenPad, btnVolt, btnSecondary } from '../shared/ds'
import { useUnits } from '../shared/hooks/useUnits'
import { hapticLight, hapticMedium } from '../shared/utils/haptics'
import { apiErrorMessage } from '../shared/utils/fetchClient'
import { ConfirmModal } from '../shared/components/ConfirmModal'
import { seriesApi } from '../features/series/api'
import { RunSummary, SeriesDetail } from '../features/series/types'
import { eventTypeLabel, fmtDistance, fmtDuration, fmtRunDate } from '../features/series/format'
import { EventSheet } from '../features/series/components/EventSheet'
import { MoveRunSheet } from '../features/series/components/MoveRunSheet'
import { forgetSplitRecords } from '../features/series/hooks/useSplitRecords'
import { CANCEL_REASONS } from '../features/events/types'

// Runs over different distances (a course change, a DNF) aren't compared
const comparable = (a: RunSummary, b: RunSummary) =>
  a.distanceMeters === null || b.distanceMeters === null ||
  Math.abs(a.distanceMeters - b.distanceMeters) <= Math.max(a.distanceMeters, b.distanceMeters) * 0.03

export const SeriesDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { useMetric } = useUnits()
  const [series, setSeries]     = useState<SeriesDetail | null>(null)
  const [error, setError]       = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [moving, setMoving]     = useState<RunSummary | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!id) return
    seriesApi.get(id).then(setSeries).catch(() => setError(true))
  }, [id])

  useEffect(() => { load() }, [load])

  if (error) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.textSecondary, margin: '0 0 16px' }}>Event not found.</p>
        <button onClick={() => navigate('/series')} style={{ ...btnSecondary, width: 'auto', padding: '10px 20px' }}>Back to Events</button>
      </div>
    )
  }
  if (!series) {
    return <div style={centerStyle}><p style={{ fontFamily: F.ui, color: C.textSecondary }}>Loading event...</p></div>
  }

  const fastestSplit = useMetric ? series.fastestSplit.kilometer : series.fastestSplit.mile
  // Each run's change from the one before it (the list is newest first)
  const change = (i: number): number | null => {
    const run  = series.runs[i]
    const prev = series.runs.slice(i + 1).find((r) => r.finishSeconds !== null)
    if (run.finishSeconds === null || !prev || !comparable(run, prev)) return null
    return run.finishSeconds - prev.finishSeconds!
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', backgroundColor: C.base }}>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>

        {/* Back row */}
        <div style={{ padding: `16px ${screenPad}px 0` }}>
          <button
            onClick={() => { hapticLight(); navigate('/series') }}
            style={{ background: 'none', border: 'none', color: C.textSecondary, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: F.ui, fontSize: 14, padding: '4px 0' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Events
          </button>
        </div>

        {/* Name */}
        <div style={{ padding: `14px ${screenPad}px 0`, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <h1 style={{ fontFamily: F.display, fontSize: 24, fontWeight: 700, letterSpacing: '-.02em', color: C.textPrimary, margin: 0, flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            {series.name}
          </h1>
          <button
            onClick={() => { hapticLight(); setRenaming(true) }}
            aria-label="Edit event"
            style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 10, border: `1px solid ${C.hairline}`, background: C.surface, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
          </button>
        </div>

        {/* Type - what its gold splits are measured against */}
        <div style={{ padding: `10px ${screenPad}px 0`, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={() => { hapticLight(); setRenaming(true) }}
            style={{
              padding: '5px 12px', borderRadius: 100, cursor: 'pointer',
              border: `1px solid ${series.type === 'Training' ? C.hairline : 'rgba(200,249,78,0.35)'}`,
              background: series.type === 'Training' ? C.surface : C.voltSoft,
              color: series.type === 'Training' ? C.textSecondary : C.volt,
              fontFamily: F.ui, fontSize: 12, fontWeight: 700,
            }}
          >
            {eventTypeLabel(series.type, series.customDistanceMeters, useMetric)}
          </button>
          <span style={{ fontFamily: F.ui, fontSize: 12, color: C.textTertiary }}>
            {series.type === 'Training' ? 'No gold splits for training' : 'Gold splits compare against all your runs of this type'}
          </span>
        </div>

        {/* Stat strip */}
        <div style={{ display: 'flex', margin: `16px ${screenPad}px 0`, background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16, overflow: 'hidden' }}>
          <StatCell label="Runs" value={String(series.runs.length)} />
          <div style={{ width: 1, background: C.hairline }} />
          <StatCell label="Best" value={series.bestSeconds !== null ? fmtDuration(series.bestSeconds) : '--'} highlight />
          <div style={{ width: 1, background: C.hairline }} />
          <StatCell label={useMetric ? 'Fastest km' : 'Fastest mile'} value={fastestSplit !== null ? fmtDuration(fastestSplit) : '--'} gold={fastestSplit !== null} />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, padding: `14px ${screenPad}px 0` }}>
          <button
            onClick={() => { hapticMedium(); navigate(`/events/new?seriesId=${series.id}`) }}
            style={{ ...btnVolt, flex: 1, padding: '13px 12px', fontSize: 14 }}
          >
            Start a run
          </button>
          <button
            onClick={() => { hapticLight(); navigate(`/series/${series.id}/add`) }}
            style={{ ...btnSecondary, flex: 1, padding: '13px 12px', fontSize: 14 }}
          >
            Add past run
          </button>
        </div>

        {/* Runs */}
        <div style={{ padding: `22px ${screenPad}px 0` }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 4px' }}>
            Runs
          </p>
          {series.runs.length === 0 ? (
            <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '10px 0 0', lineHeight: 1.5 }}>
              No runs in this event yet. Start one, add one you ran without RunScope, or move one here from another event.
            </p>
          ) : series.runs.map((run, i) => (
            <RunRow
              key={run.id}
              run={run}
              useMetric={useMetric}
              change={change(i)}
              isBest={run.finishSeconds !== null && run.finishSeconds === series.bestSeconds}
              isLast={i === series.runs.length - 1}
              onOpen={() => { hapticLight(); navigate(run.isManual ? `/runs/${run.id}` : `/events/past/${run.id}`) }}
              onMove={() => { hapticLight(); setMoving(run) }}
            />
          ))}
        </div>

        {/* Delete the event, runs and all */}
        <div style={{ padding: `28px ${screenPad}px 0` }}>
          <button
            onClick={() => { hapticLight(); setDeleting(true) }}
            style={{
              width: '100%', padding: '14px', borderRadius: 16, border: '1px solid rgba(255,82,71,.25)',
              background: 'rgba(255,82,71,.08)', color: C.red, fontFamily: F.ui, fontSize: 15, fontWeight: 700, cursor: 'pointer',
            }}
          >
            Delete event
          </button>
          {deleteError && <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: '10px 0 0', textAlign: 'center' }}>{deleteError}</p>}
        </div>
        <div style={{ height: 28 }} />
      </div>

      {renaming && (
        <EventSheet
          title="Edit event"
          initial={{ name: series.name, type: series.type, customDistanceMeters: series.customDistanceMeters }}
          confirmLabel="Save"
          onClose={() => setRenaming(false)}
          onSave={async (fields) => {
            const saved = await seriesApi.update(series.id, fields)
            // A new type changes which runs every gold split is measured against
            forgetSplitRecords()
            setSeries({ ...series, name: saved.name, type: saved.type, customDistanceMeters: saved.customDistanceMeters })
            setRenaming(false)
          }}
        />
      )}

      {moving && (
        <MoveRunSheet
          runId={moving.id}
          currentId={series.id}
          suggestName={moving.routeName ?? ''}
          onClose={() => setMoving(null)}
          onMoved={() => {
            setMoving(null)
            // Moving the last run out removes the event, so head back to the list
            if (series.runs.length === 1) navigate('/series', { replace: true })
            else load()
          }}
        />
      )}

      {deleting && (
        <ConfirmModal
          title="Delete this event?"
          message={series.runs.length === 0
            ? `${series.name} has no runs, so nothing else is lost.`
            : `Its ${series.runs.length === 1 ? 'run' : `${series.runs.length} runs`} will be deleted too, splits, replays and all.`}
          confirmLabel="Delete event"
          destructive
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            hapticMedium()
            try {
              await seriesApi.remove(series.id)
              forgetSplitRecords()
              navigate('/series', { replace: true })
            } catch (err) {
              setDeleting(false)
              setDeleteError(apiErrorMessage(err, "Couldn't delete this event. Try again."))
            }
          }}
        />
      )}
    </div>
  )
}

const RunRow = ({ run, useMetric, change, isBest, isLast, onOpen, onMove }: {
  run:       RunSummary
  useMetric: boolean
  change:    number | null
  isBest:    boolean
  isLast:    boolean
  onOpen:    () => void
  onMove:    () => void
}) => {
  const cancelled = run.status === 'Cancelled'
  const status    = cancelled
    ? CANCEL_REASONS.find((r) => r.value === run.cancelReason)?.label ?? 'Cancelled'
    : run.status === 'Ended' ? 'Ended early' : run.status

  const detail = [
    run.isManual ? 'Added manually' : run.routeName,
    run.distanceMeters ? fmtDistance(run.distanceMeters, useMetric) : null,
  ].filter(Boolean).join(' · ')

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, borderBottom: isLast ? 'none' : `1px solid ${C.hairline}` }}>
      <div onClick={onOpen} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 0', cursor: 'pointer' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ fontFamily: F.ui, fontSize: 15, fontWeight: 600, color: C.textPrimary }}>{fmtRunDate(run.date)}</span>
            {isBest && (
              <span style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 700, color: C.volt, background: 'rgba(200,249,78,0.12)', padding: '2px 6px', borderRadius: 4, letterSpacing: '.06em' }}>
                BEST
              </span>
            )}
          </div>
          <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {detail}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {run.finishSeconds !== null ? (
            <>
              <div style={{ fontFamily: F.display, fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: C.textPrimary }}>
                {fmtDuration(run.finishSeconds)}
              </div>
              {change !== null && (
                <div style={{ fontFamily: F.display, fontSize: 11.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2, color: Math.round(change) === 0 ? C.textSecondary : change < 0 ? C.green : C.red }}>
                  {Math.round(change) === 0 ? '±0s' : `${change < 0 ? '-' : '+'}${fmtDuration(Math.abs(change))}`}
                </div>
              )}
            </>
          ) : (
            <span style={{ fontFamily: F.ui, fontSize: 12, color: cancelled ? C.red : C.textTertiary }}>{status}</span>
          )}
        </div>
      </div>
      <button
        onClick={onMove}
        aria-label="Move to another event"
        style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 10, border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.textTertiary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 4 3 8l4 4" /><path d="M3 8h13" /><path d="m17 20 4-4-4-4" /><path d="M21 16H8" />
        </svg>
      </button>
    </div>
  )
}

const StatCell = ({ label, value, highlight, gold }: { label: string; value: string; highlight?: boolean; gold?: boolean }) => (
  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 6px', gap: 4 }}>
    <span style={{ fontFamily: F.ui, fontSize: 10.5, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: C.textTertiary, whiteSpace: 'nowrap' }}>
      {label}
    </span>
    <span
      className={gold ? 'rs-gold-text' : undefined}
      style={{ fontFamily: F.display, fontSize: 17, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: value === '--' ? C.textTertiary : highlight ? C.volt : C.textPrimary }}
    >
      {value}
    </span>
  </div>
)

const centerStyle: React.CSSProperties = {
  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 24px',
}
