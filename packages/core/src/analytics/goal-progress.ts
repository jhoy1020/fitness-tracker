import type { Goal } from '../domain/types.js'
import { linearTrend } from './time-series.js'

export type GoalPace = 'ahead' | 'on-track' | 'behind' | 'no-data'

export interface GoalProgress {
  goal: Goal
  currentValue: number | null
  /** 0..1 progress from startValue to targetValue; null without a start baseline. */
  fraction: number | null
  achieved: boolean
  /** Trend-projected value at the target date (goals with a date only). */
  projectedValueAtTarget: number | null
  /** Trend-projected achievement date, epoch ms (when the trend rises). */
  projectedAchieveDate: number | null
  pace: GoalPace
  /** Projection line endpoints for charting: [ [t, value], [t, value] ]. */
  projection: Array<[number, number]> | null
}

/** How much of the recent history feeds the trend projection. */
export const PROJECTION_WINDOW_DAYS = 120
export const PROJECTION_MIN_POINTS = 3
/** Projected ≥ 5% above target at the deadline counts as ahead. */
const AHEAD_MARGIN = 1.05

/**
 * Computes progress + projection for a goal from its metric's time series
 * (per-session values for e1rm/weight/reps goals, per-week for volume goals).
 */
export function computeGoalProgress(
  goal: Goal,
  series: Array<{ t: number; value: number }>,
  now: number,
): GoalProgress {
  const sorted = [...series].sort((a, b) => a.t - b.t)
  const currentValue = sorted.length > 0 ? Math.max(...sorted.map((p) => p.value)) : null
  const achieved = currentValue !== null && currentValue >= goal.targetValue

  const start = goal.startValue
  let fraction: number | null = null
  if (currentValue !== null && start !== null && goal.targetValue > start) {
    fraction = Math.min(1, Math.max(0, (currentValue - start) / (goal.targetValue - start)))
  } else if (achieved) {
    fraction = 1
  }

  const windowStart = now - PROJECTION_WINDOW_DAYS * 86_400_000
  const recent = sorted.filter((p) => p.t >= windowStart)
  const trend = recent.length >= PROJECTION_MIN_POINTS ? linearTrend(recent) : null

  let projectedValueAtTarget: number | null = null
  let projectedAchieveDate: number | null = null
  let projection: Array<[number, number]> | null = null
  let pace: GoalPace = 'no-data'

  if (trend && recent.length > 0) {
    const first = recent[0]!
    if (goal.targetDate !== null) {
      projectedValueAtTarget = trend.valueAt(goal.targetDate)
      projection = [
        [first.t, trend.valueAt(first.t)],
        [goal.targetDate, projectedValueAtTarget],
      ]
      pace = achieved
        ? 'ahead'
        : projectedValueAtTarget >= goal.targetValue * AHEAD_MARGIN
          ? 'ahead'
          : projectedValueAtTarget >= goal.targetValue
            ? 'on-track'
            : 'behind'
    }
    if (trend.slopePerDay > 0 && !achieved) {
      const last = recent.at(-1)!
      const valueNow = trend.valueAt(last.t)
      const daysToTarget = (goal.targetValue - valueNow) / trend.slopePerDay
      if (daysToTarget >= 0 && daysToTarget < 365 * 5) {
        projectedAchieveDate = last.t + daysToTarget * 86_400_000
      }
      if (goal.targetDate === null) {
        const horizon = projectedAchieveDate ?? now + 90 * 86_400_000
        projection = [
          [recent[0]!.t, trend.valueAt(recent[0]!.t)],
          [horizon, trend.valueAt(horizon)],
        ]
      }
    }
  }

  return {
    goal,
    currentValue,
    fraction,
    achieved,
    projectedValueAtTarget,
    projectedAchieveDate,
    pace,
    projection,
  }
}
