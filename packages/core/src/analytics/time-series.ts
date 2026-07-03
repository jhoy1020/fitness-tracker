import type { SetType } from '../domain/types.js'
import { countsForRecords } from './records.js'
import { estimateOneRepMax } from './e1rm.js'
import type { RecordSetEntry } from './records.js'

/** One workout session summarized for charting. */
export interface SessionPoint {
  workoutId: string
  /** Workout start, epoch ms. */
  startTime: number
  topSetWeightKg: number | null
  bestE1rmKg: number | null
  volumeKg: number
}

/** Set row with enough context for volume bucketing. */
export interface VolumeSetEntry {
  exerciseId: string
  workoutId: string
  /** Workout start, epoch ms UTC. */
  achievedAt: number
  tzOffsetMin: number | null
  setType: SetType
  weightKg: number | null
  reps: number | null
}

/** Groups an exercise's set history into chronological per-session points. */
export function buildSessionSeries(entries: RecordSetEntry[]): SessionPoint[] {
  const sessions = new Map<string, SessionPoint>()
  for (const entry of entries) {
    if (!countsForRecords(entry.setType)) continue
    let session = sessions.get(entry.workoutId)
    if (!session) {
      session = {
        workoutId: entry.workoutId,
        startTime: entry.achievedAt,
        topSetWeightKg: null,
        bestE1rmKg: null,
        volumeKg: 0,
      }
      sessions.set(entry.workoutId, session)
    }
    if (entry.weightKg !== null && entry.weightKg > 0) {
      if (session.topSetWeightKg === null || entry.weightKg > session.topSetWeightKg) {
        session.topSetWeightKg = entry.weightKg
      }
      if (entry.reps !== null) {
        session.volumeKg += entry.weightKg * entry.reps
        const e1rm = estimateOneRepMax(entry.weightKg, entry.reps)
        if (e1rm !== null && (session.bestE1rmKg === null || e1rm > session.bestE1rmKg)) {
          session.bestE1rmKg = e1rm
        }
      }
    }
  }
  return [...sessions.values()].sort((a, b) => a.startTime - b.startTime)
}

/**
 * Local calendar date ('YYYY-MM-DD') for a UTC timestamp, using the workout's
 * recorded timezone offset (falls back to UTC when unknown).
 */
export function localDateKey(epochMs: number, tzOffsetMin: number | null): string {
  const local = new Date(epochMs + (tzOffsetMin ?? 0) * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`
}

/** Monday of the local week containing the timestamp, as 'YYYY-MM-DD'. */
export function localWeekStartKey(epochMs: number, tzOffsetMin: number | null): string {
  const local = new Date(epochMs + (tzOffsetMin ?? 0) * 60_000)
  const dow = (local.getUTCDay() + 6) % 7 // Monday = 0
  local.setUTCDate(local.getUTCDate() - dow)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`
}

export interface WeeklyVolumePoint {
  /** Local Monday, 'YYYY-MM-DD'. */
  weekStart: string
  volumeKg: number
  setCount: number
}

/** Buckets set volume into local weeks (warmups excluded). */
export function weeklyVolume(entries: VolumeSetEntry[]): WeeklyVolumePoint[] {
  const weeks = new Map<string, WeeklyVolumePoint>()
  for (const entry of entries) {
    if (!countsForRecords(entry.setType)) continue
    const key = localWeekStartKey(entry.achievedAt, entry.tzOffsetMin)
    let week = weeks.get(key)
    if (!week) {
      week = { weekStart: key, volumeKg: 0, setCount: 0 }
      weeks.set(key, week)
    }
    week.setCount++
    if (entry.weightKg !== null && entry.reps !== null) {
      week.volumeKg += entry.weightKg * entry.reps
    }
  }
  return [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart))
}

export interface CalendarDay {
  /** Local date, 'YYYY-MM-DD'. */
  date: string
  setCount: number
}

/** Per-local-day set counts for the training calendar heatmap. */
export function trainingCalendar(entries: VolumeSetEntry[]): CalendarDay[] {
  const days = new Map<string, number>()
  for (const entry of entries) {
    const key = localDateKey(entry.achievedAt, entry.tzOffsetMin)
    days.set(key, (days.get(key) ?? 0) + 1)
  }
  return [...days.entries()]
    .map(([date, setCount]) => ({ date, setCount }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Least-squares fit over (t, value) points. Returns null for fewer than 2 points. */
export function linearTrend(
  points: Array<{ t: number; value: number }>,
): { slopePerDay: number; valueAt(t: number): number } | null {
  if (points.length < 2) return null
  const n = points.length
  const meanT = points.reduce((s, p) => s + p.t, 0) / n
  const meanV = points.reduce((s, p) => s + p.value, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    num += (p.t - meanT) * (p.value - meanV)
    den += (p.t - meanT) ** 2
  }
  if (den === 0) return null
  const slope = num / den // per ms
  const intercept = meanV - slope * meanT
  return {
    slopePerDay: slope * 86_400_000,
    valueAt: (t: number) => intercept + slope * t,
  }
}
