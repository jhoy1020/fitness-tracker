import { linearTrend, type SessionPoint } from '../analytics/time-series.js'

export interface PlateauCheck {
  plateaued: boolean
  /** e1RM change per week over the window (kg). */
  slopePerWeek: number | null
  windowSessions: number
  message: string | null
}

/** Sessions inspected for stalling. */
export const PLATEAU_WINDOW_SESSIONS = 6
/** The window must span at least this long to call it a plateau. */
export const PLATEAU_MIN_SPAN_DAYS = 21
/** Weekly e1RM gain below this (kg) counts as flat. */
export const PLATEAU_FLAT_KG_PER_WEEK = 0.25

/** Flags a stalled e1RM trend over the recent sessions. */
export function checkPlateau(series: SessionPoint[]): PlateauCheck {
  const points = series
    .filter((p) => p.bestE1rmKg !== null)
    .map((p) => ({ t: p.startTime, value: p.bestE1rmKg! }))
    .slice(-PLATEAU_WINDOW_SESSIONS)

  if (points.length < PLATEAU_WINDOW_SESSIONS) {
    return { plateaued: false, slopePerWeek: null, windowSessions: points.length, message: null }
  }
  const spanDays = (points.at(-1)!.t - points[0]!.t) / 86_400_000
  const trend = linearTrend(points)
  if (!trend || spanDays < PLATEAU_MIN_SPAN_DAYS) {
    return { plateaued: false, slopePerWeek: null, windowSessions: points.length, message: null }
  }
  const slopePerWeek = trend.slopePerDay * 7
  if (slopePerWeek < PLATEAU_FLAT_KG_PER_WEEK) {
    return {
      plateaued: true,
      slopePerWeek,
      windowSessions: points.length,
      message:
        slopePerWeek < 0
          ? `Estimated 1RM has been falling over your last ${points.length} sessions — consider a deload week or switching rep ranges.`
          : `Estimated 1RM has been flat over your last ${points.length} sessions — consider a deload, more volume, or a different rep range.`,
    }
  }
  return { plateaued: false, slopePerWeek, windowSessions: points.length, message: null }
}
