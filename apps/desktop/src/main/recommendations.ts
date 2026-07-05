import {
  buildSessionSeries,
  checkPlateau,
  DEFAULT_DOUBLE_PROGRESSION,
  lbToKg,
  recommendNext,
  roundToLoadableKg,
  UNMAPPED_EXERCISE_ID,
  type AppApi,
  type DoubleProgressionConfig,
  type RecommendConfig,
  type Recommendation,
  type RecordSetEntry,
  type RecSession,
  type WeightRounder,
} from '@fitness/core'
import type { AppDatabase } from '@fitness/db'

/** Exercises untouched for this long drop off the "next workout" list. */
const RECENT_TRAINING_WINDOW_MS = 60 * 86_400_000

function toSessions(entries: RecordSetEntry[]): RecSession[] {
  const byWorkout = new Map<string, RecSession>()
  for (const entry of entries) {
    let session = byWorkout.get(entry.workoutId)
    if (!session) {
      session = { workoutId: entry.workoutId, startTime: entry.achievedAt, sets: [] }
      byWorkout.set(entry.workoutId, session)
    }
    session.sets.push({ setType: entry.setType, weightKg: entry.weightKg, reps: entry.reps })
  }
  return [...byWorkout.values()]
}

/** The load an active goal for this exercise caps suggestions at, if any. */
async function goalWeightKgFor(db: AppDatabase, exerciseId: string): Promise<number | null> {
  const goals = (await db.goals.list({ activeOnly: true })).filter(
    (g) => g.exerciseId === exerciseId && !g.achievedAt,
  )
  const repScheme = goals.find((g) => g.metric === 'rep_scheme' && g.atWeightKg != null)
  if (repScheme?.atWeightKg != null) return repScheme.atWeightKg
  const weightGoal = goals.find((g) => g.metric === 'weight')
  return weightGoal?.targetValue ?? null
}

export function createRecommendationsApi(db: AppDatabase): Pick<AppApi, 'recommendations'> {
  async function defaultConfig(): Promise<DoubleProgressionConfig> {
    const settings = await db.settings.getSettings()
    return {
      ...DEFAULT_DOUBLE_PROGRESSION,
      // 5 lb jumps for lb users (2.5/side), 2.5 kg for kg users.
      incrementKg: settings.displayUnit === 'lb' ? lbToKg(5) : 2.5,
    }
  }

  async function rounderFor(exerciseId: string): Promise<WeightRounder> {
    const exercise = await db.exercises.get(exerciseId)
    if (exercise?.equipment !== 'barbell') {
      return (kg) => Math.round(kg * 10) / 10
    }
    const bars = await db.settings.listBars()
    const plates = await db.settings.listPlates()
    const bar = bars.find((b) => b.isDefault) ?? bars[0]
    if (!bar || plates.length === 0) return (kg) => Math.round(kg * 10) / 10
    return (kg) => roundToLoadableKg(kg, bar, plates)
  }

  async function recommend(exerciseId: string): Promise<Recommendation | null> {
    const exercise = await db.exercises.get(exerciseId)
    if (!exercise || exercise.id === UNMAPPED_EXERCISE_ID) return null
    const entries = await db.workouts.recordEntries(exerciseId)
    if (entries.length === 0) return null

    const base = (await db.progressionConfig.get(exerciseId)) ?? (await defaultConfig())
    const round = await rounderFor(exerciseId)
    const sessions = toSessions(entries)
    const goalWeightKg = await goalWeightKgFor(db, exerciseId)
    const config: RecommendConfig = {
      targetSets: base.targetSets,
      repsMin: base.repsMin,
      repsMax: base.repsMax,
      incrementKg: base.incrementKg,
      goalWeightKg,
    }
    // Suggest from recent proven performance, not full-history replay.
    const result = recommendNext(config, sessions, round)
    const plateau = checkPlateau(buildSessionSeries(entries))
    const lastTrainedAt = Math.max(...sessions.map((s) => s.startTime))

    return {
      exerciseId,
      exerciseName: exercise.name,
      prescription: result.prescription,
      lastEvent: result.achievedGoal ? 'increase' : null,
      explanation: result.explanation,
      plateau,
      lastTrainedAt,
    }
  }

  return {
    recommendations: {
      nextWorkout: async () => {
        const cutoff = Date.now() - RECENT_TRAINING_WINDOW_MS
        const exerciseIds = (await db.workouts.exerciseIdsWithSets()).filter(
          (id) => id !== UNMAPPED_EXERCISE_ID,
        )
        const recommendations: Recommendation[] = []
        for (const exerciseId of exerciseIds) {
          const rec = await recommend(exerciseId)
          if (rec && rec.lastTrainedAt !== null && rec.lastTrainedAt >= cutoff) {
            recommendations.push(rec)
          }
        }
        // Most-due first: the longer since you trained it, the higher it sorts.
        return recommendations.sort((a, b) => (a.lastTrainedAt ?? 0) - (b.lastTrainedAt ?? 0))
      },

      forExercise: (exerciseId) => recommend(exerciseId),

      getConfig: async (exerciseId) =>
        (await db.progressionConfig.get(exerciseId)) ?? (await defaultConfig()),

      setConfig: (exerciseId, config) => db.progressionConfig.set(exerciseId, config),
    },
  }
}
