import type { ExerciseRecord, SetType } from '../domain/types.js'
import { E1RM_MAX_REPS, estimateOneRepMax } from './e1rm.js'

/** A completed set with just enough workout context to compute records. */
export interface RecordSetEntry {
  setId: string
  workoutId: string
  /** Workout start time (epoch ms) — records are dated by session. */
  achievedAt: number
  setType: SetType
  weightKg: number | null
  reps: number | null
}

/** Warmups never count toward records or volume. */
export function countsForRecords(setType: SetType): boolean {
  return setType !== 'warmup'
}

/**
 * Computes the current best records for one exercise from its full set
 * history. Pure and deterministic: the records cache is always fully
 * recomputable from sets, so edits and deletes can never corrupt it.
 */
export function computeExerciseRecords(exerciseId: string, entries: RecordSetEntry[]): ExerciseRecord[] {
  const records: ExerciseRecord[] = []
  const scorable = entries.filter(
    (entry) => countsForRecords(entry.setType) && entry.weightKg !== null && entry.weightKg > 0,
  )

  // Heaviest weight on any set.
  let weightBest: RecordSetEntry | null = null
  for (const entry of scorable) {
    if (!weightBest || entry.weightKg! > weightBest.weightKg!) weightBest = entry
  }
  if (weightBest) {
    records.push({
      exerciseId,
      recordType: 'weight',
      repCount: null,
      value: weightBest.weightKg!,
      weightKg: weightBest.weightKg,
      setId: weightBest.setId,
      workoutId: weightBest.workoutId,
      achievedAt: weightBest.achievedAt,
    })
  }

  // Best estimated 1RM.
  let e1rmBest: { entry: RecordSetEntry; value: number } | null = null
  for (const entry of scorable) {
    if (entry.reps === null) continue
    const value = estimateOneRepMax(entry.weightKg!, entry.reps)
    if (value !== null && (!e1rmBest || value > e1rmBest.value)) {
      e1rmBest = { entry, value }
    }
  }
  if (e1rmBest) {
    records.push({
      exerciseId,
      recordType: 'e1rm',
      repCount: null,
      value: e1rmBest.value,
      weightKg: e1rmBest.entry.weightKg,
      setId: e1rmBest.entry.setId,
      workoutId: e1rmBest.entry.workoutId,
      achievedAt: e1rmBest.entry.achievedAt,
    })
  }

  // Best single-session volume (sum of weight * reps).
  const volumeByWorkout = new Map<string, { volume: number; achievedAt: number }>()
  for (const entry of scorable) {
    if (entry.reps === null) continue
    const existing = volumeByWorkout.get(entry.workoutId)
    const volume = (existing?.volume ?? 0) + entry.weightKg! * entry.reps
    volumeByWorkout.set(entry.workoutId, { volume, achievedAt: entry.achievedAt })
  }
  let volumeBest: { workoutId: string; volume: number; achievedAt: number } | null = null
  for (const [workoutId, { volume, achievedAt }] of volumeByWorkout) {
    if (!volumeBest || volume > volumeBest.volume) volumeBest = { workoutId, volume, achievedAt }
  }
  if (volumeBest) {
    records.push({
      exerciseId,
      recordType: 'session_volume',
      repCount: null,
      value: volumeBest.volume,
      weightKg: null,
      setId: null,
      workoutId: volumeBest.workoutId,
      achievedAt: volumeBest.achievedAt,
    })
  }

  // Rep-max table: heaviest set at each rep count 1–12. A set of N reps also
  // proves you can do fewer reps at that weight, so weight qualifies for all
  // rep counts <= reps.
  for (let repCount = 1; repCount <= E1RM_MAX_REPS; repCount++) {
    let best: RecordSetEntry | null = null
    for (const entry of scorable) {
      if (entry.reps === null || entry.reps < repCount) continue
      if (!best || entry.weightKg! > best.weightKg!) best = entry
    }
    if (best) {
      records.push({
        exerciseId,
        recordType: 'rep_max',
        repCount,
        value: best.weightKg!,
        weightKg: best.weightKg,
        setId: best.setId,
        workoutId: best.workoutId,
        achievedAt: best.achievedAt,
      })
    }
  }

  return records
}
