import { useEffect, useState } from 'react'
import { C, F, screenPad } from '../../../shared/ds'
import { apiErrorMessage } from '../../../shared/utils/fetchClient'
import { hapticMedium } from '../../../shared/utils/haptics'
import { seriesApi } from '../api'
import { SeriesChoice, SeriesSummary } from '../types'
import { choiceIsValid } from '../format'
import { forgetSplitRecords } from '../hooks/useSplitRecords'
import { SeriesPicker } from './SeriesPicker'

interface Props {
  runId:        string
  currentId:    string
  suggestName?: string
  onMoved:      (to: { seriesId: string; seriesName: string }) => void
  onClose:      () => void
}

// Files a run under a different event, or a brand new one
export const MoveRunSheet = ({ runId, currentId, suggestName, onMoved, onClose }: Props) => {
  const [series, setSeries] = useState<SeriesSummary[] | null>(null)
  const [choice, setChoice] = useState<SeriesChoice | null>({ seriesId: currentId })
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<string | null>(null)

  useEffect(() => {
    seriesApi.list().then(setSeries).catch(() => setSeries([]))
  }, [])

  const unchanged = choice?.seriesId === currentId
  const canSave   = choiceIsValid(choice) && !unchanged && !saving

  const save = async () => {
    if (!canSave || !choice) return
    hapticMedium()
    setSaving(true)
    setError(null)
    try {
      const to = await seriesApi.moveRun(runId, choice.seriesId ? { seriesId: choice.seriesId } : { newSeriesName: choice.newSeriesName!.trim() })
      forgetSplitRecords()
      onMoved(to)
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't move this run. Try again."))
      setSaving(false)
    }
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width:         '100%',
          maxWidth:      480,
          maxHeight:     '85vh',
          background:    C.base,
          borderRadius:  '20px 20px 0 0',
          border:        `1px solid ${C.hairline}`,
          borderBottom:  'none',
          padding:       `24px ${screenPad}px 32px`,
          display:       'flex',
          flexDirection: 'column',
          gap:           14,
          boxSizing:     'border-box',
        }}
      >
        <div>
          <p style={{ fontFamily: F.ui, fontSize: 16, fontWeight: 700, color: C.textPrimary, margin: 0 }}>Move to event</p>
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '2px 0 0', lineHeight: 1.5 }}>
            Gold splits are measured against the other runs in the same event.
          </p>
        </div>

        <div style={{ minHeight: 0, overflowY: 'auto' }}>
          <SeriesPicker series={series} choice={choice} onChange={setChoice} suggestName={suggestName} currentId={currentId} maxHeight={9999} />
        </div>

        {error && <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: 0, textAlign: 'center' }}>{error}</p>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            onClick={save}
            disabled={!canSave}
            style={{
              padding: '15px', borderRadius: 14, border: 'none',
              background: canSave ? C.volt : C.elevated, color: canSave ? C.base : C.textTertiary,
              fontFamily: F.ui, fontSize: 15, fontWeight: 700, cursor: canSave ? 'pointer' : 'default',
            }}
          >
            {saving ? 'Moving...' : 'Move run'}
          </button>
          <button
            onClick={onClose}
            style={{ padding: '12px', borderRadius: 14, border: 'none', background: 'none', color: C.textTertiary, fontFamily: F.ui, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
