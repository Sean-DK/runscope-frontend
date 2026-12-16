import { ConfirmModal } from '../../../shared/components/ConfirmModal'
import { C, F } from '../../../shared/ds'
import { hapticMedium } from '../../../shared/utils/haptics'
import { Split } from '../../spectator/utils/splits'
import { seriesApi } from '../api'
import { forgetSplitRecords } from '../hooks/useSplitRecords'

const splitName = (split: Split, unitMeters: number, useMetric: boolean): string =>
  split.state === 'final'
    ? `the last ${(split.distance / unitMeters).toFixed(1)} ${useMetric ? 'km' : 'mi'}`
    : `${useMetric ? 'km' : 'mile'} ${split.index}`

interface Props {
  runId:      string
  split:      Split
  flagged:    boolean
  unitMeters: number
  useMetric:  boolean
  onClose:    () => void
  onChanged:  () => void
}

// Marks a split as bad data (GPS drift and the like) so it isn't counted for
// gold splits, or counts it again. The times themselves are left alone.
export const SplitFlagSheet = ({ runId, split, flagged, unitMeters, useMetric, onClose, onChanged }: Props) => {
  const name  = splitName(split, unitMeters, useMetric)
  const start = split.startDistance
  const end   = split.startDistance + split.distance

  const confirm = async () => {
    hapticMedium()
    try {
      if (flagged) await seriesApi.unflagSplit(runId, start, end)
      else await seriesApi.flagSplit(runId, start, end)
      forgetSplitRecords()
      onChanged()
    } finally {
      onClose()
    }
  }

  return flagged ? (
    <ConfirmModal
      title={`Count ${name} again?`}
      message="It'll count toward gold splits again, in this run and later ones."
      confirmLabel="Count it again"
      onConfirm={confirm}
      onCancel={onClose}
    />
  ) : (
    <ConfirmModal
      title={`Mark ${name} as erroneous?`}
      message="For GPS glitches and the like. It won't count toward gold splits, in this run or later ones. Your times stay as they are."
      confirmLabel="Mark as erroneous"
      onConfirm={confirm}
      onCancel={onClose}
    />
  )
}

// Under a run's splits on the runner's own pages
export const SplitFlagHint = () => (
  <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textTertiary, margin: '12px 0 0', lineHeight: 1.45 }}>
    Split thrown off by bad GPS? Tap it to mark it as erroneous so it doesn't count toward gold splits.
  </p>
)
