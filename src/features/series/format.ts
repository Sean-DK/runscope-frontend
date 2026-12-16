import { SeriesChoice } from './types'

// 25:04 or 1:52:10
export const fmtDuration = (seconds: number): string => {
  const total = Math.round(seconds)
  const h   = Math.floor(total / 3600)
  const m   = Math.floor((total % 3600) / 60)
  const s   = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

export const fmtRunDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export const fmtDistance = (meters: number, metric: boolean): string =>
  metric ? `${(meters / 1000).toFixed(1)} km` : `${(meters / 1609.344).toFixed(1)} mi`

// Event names are compared the way the server does: trimmed, any case
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const choiceIsValid = (choice: SeriesChoice | null): choice is SeriesChoice =>
  !!choice && (!!choice.seriesId || !!choice.newSeriesName?.trim())

// What the runner sees for the event they've picked
export const choiceName = (choice: SeriesChoice | null, names: { id: string; name: string }[] | null): string | null => {
  if (!choice) return null
  if (choice.seriesId) return names?.find((s) => s.id === choice.seriesId)?.name ?? null
  return choice.newSeriesName?.trim() || null
}

// Reads a time typed as 6:42, 1:06:42, or just the digits (642 is 6:42,
// 10642 is 1:06:42). Null for anything that isn't a real time.
export const parseClock = (raw: string): number | null => {
  const text = raw.trim()
  if (!text) return null
  let parts: number[]
  if (text.includes(':')) {
    if (!/^\d{1,3}(:\d{1,2}){1,2}$/.test(text)) return null
    parts = text.split(':').map(Number)
  } else {
    if (!/^\d{1,7}$/.test(text)) return null
    const d = text.padStart(2, '0')
    parts = [Number(d.slice(0, -4) || 0), Number(d.slice(-4, -2) || 0), Number(d.slice(-2))]
  }
  const [h, m, s] = parts.length === 3 ? parts : [0, parts[0], parts[1]]
  if (s >= 60 || (h > 0 && m >= 60)) return null
  const total = h * 3600 + m * 60 + s
  return total > 0 ? total : null
}

// How many splits a run of this length has: every full unit, plus the leftover
// if it's long enough to count (the server checks the same thing)
export const splitCountFor = (meters: number, unitMeters: number): number => {
  if (!(meters > 0)) return 0
  const full = Math.floor(meters / unitMeters + 1e-9)
  return full + (meters - full * unitMeters >= 30 ? 1 : 0)
}
