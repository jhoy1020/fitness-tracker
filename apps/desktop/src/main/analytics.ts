import {
  buildSessionSeries,
  computeGoalProgress,
  detectPrEvents,
  lbToKg,
  trainingCalendar,
  weeklyVolume,
  localWeekStartKey,
  UNMAPPED_EXERCISE_ID,
  type AppApi,
  type Goal,
  type GoalWithProgress,
  type NewGoal,
  type PrEventWithExercise,
} from '@fitness/core'
import type { AppDatabase } from '@fitness/db'

/** Time series feeding a goal's progress/projection, per metric. */
async function goalSeries(db: AppDatabase, goal: Goal): Promise<Array<{ t: number; value: number }>> {
  if (goal.metric === 'weekly_volume') {
    const entries = await db.workouts.volumeEntries(goal.exerciseId)
    return weeklyVolume(entries).map((week) => ({
      t: new Date(`${week.weekStart}T00:00:00Z`).getTime(),
      value: week.volumeKg,
    }))
  }
  const entries = await db.workouts.recordEntries(goal.exerciseId)
  if (goal.metric === 'reps_at_weight') {
    const atWeight = goal.atWeightKg ?? 0
    const bySession = new Map<string, { t: number; value: number }>()
    for (const entry of entries) {
      if (
        entry.setType !== 'warmup' &&
        entry.weightKg !== null &&
        entry.reps !== null &&
        entry.weightKg >= atWeight - 1e-9
      ) {
        const existing = bySession.get(entry.workoutId)
        if (!existing || entry.reps > existing.value) {
          bySession.set(entry.workoutId, { t: entry.achievedAt, value: entry.reps })
        }
      }
    }
    return [...bySession.values()]
  }
  if (goal.metric === 'rep_scheme') {
    // value per session = number of working sets meeting the weight AND
    // reps-per-set bar (so "5x5 @ 225" is achieved when a session has >= 5
    // such sets). targetValue is the target set count.
    const atWeight = goal.atWeightKg ?? 0
    const reps = goal.repsPerSet ?? 0
    const bySession = new Map<string, { t: number; value: number }>()
    for (const entry of entries) {
      const qualifies =
        entry.setType !== 'warmup' &&
        entry.weightKg !== null &&
        entry.reps !== null &&
        entry.weightKg >= atWeight - 1e-9 &&
        entry.reps >= reps
      const existing = bySession.get(entry.workoutId) ?? { t: entry.achievedAt, value: 0 }
      bySession.set(entry.workoutId, {
        t: entry.achievedAt,
        value: existing.value + (qualifies ? 1 : 0),
      })
    }
    return [...bySession.values()]
  }
  const series = buildSessionSeries(entries)
  return series
    .map((point) => ({
      t: point.startTime,
      value: goal.metric === 'e1rm' ? (point.bestE1rmKg ?? null) : point.topSetWeightKg,
    }))
    .filter((p): p is { t: number; value: number } => p.value !== null)
}

async function goalWithProgress(db: AppDatabase, goal: Goal): Promise<GoalWithProgress> {
  const series = await goalSeries(db, goal)
  const progress = computeGoalProgress(goal, series, Date.now())
  // Persist first-time achievement so it survives later regressions.
  if (progress.achieved && goal.achievedAt === null) {
    await db.goals.update(goal.id, { achievedAt: Date.now() })
  }
  const exercise = await db.exercises.get(goal.exerciseId)
  return { ...progress, exerciseName: exercise?.name ?? 'Unknown exercise' }
}

export function createAnalyticsApi(db: AppDatabase): Pick<AppApi, 'analytics' | 'goals'> {
  return {
    analytics: {
      exerciseSeries: async (exerciseId) =>
        buildSessionSeries(await db.workouts.recordEntries(exerciseId)),

      prEvents: async (exerciseId) => detectPrEvents(await db.workouts.recordEntries(exerciseId)),

      recentPrs: async (limit) => {
        const exerciseIds = (await db.workouts.exerciseIdsWithSets()).filter(
          (id) => id !== UNMAPPED_EXERCISE_ID,
        )
        const all: PrEventWithExercise[] = []
        for (const exerciseId of exerciseIds) {
          const exercise = await db.exercises.get(exerciseId)
          if (!exercise) continue
          const events = detectPrEvents(await db.workouts.recordEntries(exerciseId))
          all.push(
            ...events.map((event) => ({
              ...event,
              exerciseId,
              exerciseName: exercise.name,
            })),
          )
        }
        return all.sort((a, b) => b.achievedAt - a.achievedAt).slice(0, limit)
      },

      weeklyVolume: async (exerciseId) =>
        weeklyVolume(await db.workouts.volumeEntries(exerciseId ?? undefined)),

      weeklyMuscleVolume: async () => {
        const entries = await db.workouts.volumeEntries()
        const exercises = await db.exercises.list()
        const muscleByExercise = new Map(exercises.map((e) => [e.id, e.primaryMuscles]))
        const buckets = new Map<string, { weekStart: string; muscle: string; volumeKg: number }>()
        for (const entry of entries) {
          if (entry.setType === 'warmup' || entry.weightKg === null || entry.reps === null) continue
          const muscles = muscleByExercise.get(entry.exerciseId) ?? []
          const weekStart = localWeekStartKey(entry.achievedAt, entry.tzOffsetMin)
          for (const muscle of muscles) {
            const key = `${weekStart}|${muscle}`
            const bucket = buckets.get(key) ?? { weekStart, muscle, volumeKg: 0 }
            bucket.volumeKg += entry.weightKg * entry.reps
            buckets.set(key, bucket)
          }
        }
        return [...buckets.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart))
      },

      calendar: async () => trainingCalendar(await db.workouts.volumeEntries()),
    },

    goals: {
      list: async () => {
        const goals = await db.goals.list()
        const result: GoalWithProgress[] = []
        for (const goal of goals) result.push(await goalWithProgress(db, goal))
        return result
      },

      create: async (input: NewGoal) => {
        // Rep-scheme progress is "sets done of target", so it always starts at 0.
        let startValue = input.metric === 'rep_scheme' ? 0 : (input.startValue ?? null)
        if (startValue === null) {
          const tempGoal: Goal = {
            id: 'temp',
            exerciseId: input.exerciseId,
            metric: input.metric,
            targetValue: input.targetValue,
            atWeightKg: input.atWeightKg ?? null,
            repsPerSet: input.repsPerSet ?? null,
            targetDate: input.targetDate ?? null,
            startValue: null,
            startDate: Date.now(),
            isActive: true,
            achievedAt: null,
            createdAt: Date.now(),
          }
          const series = await goalSeries(db, tempGoal)
          startValue = series.length > 0 ? Math.max(...series.map((p) => p.value)) : null
        }
        await db.goals.create({ ...input, startValue, startDate: Date.now() })

        // A rep-scheme goal (e.g. 5x5 @ 225) also programs the progression
        // engine for that exercise so "Next Workout" coaches toward it: work
        // the target sets/reps, adding weight until you reach the target load.
        if (input.metric === 'rep_scheme' && input.repsPerSet && input.atWeightKg) {
          const settings = await db.settings.getSettings()
          const increment = settings.displayUnit === 'lb' ? lbToKg(5) : 2.5
          await db.progressionConfig.set(input.exerciseId, {
            targetSets: Math.max(1, Math.round(input.targetValue)),
            repsMin: input.repsPerSet,
            repsMax: input.repsPerSet,
            incrementKg: increment,
            deloadFraction: 0.1,
            failuresBeforeDeload: 2,
          })
        }
      },

      setActive: async (id, isActive) => {
        await db.goals.update(id, { isActive })
      },

      delete: (id) => db.goals.delete(id),
    },
  }
}
