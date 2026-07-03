/**
 * Platform-neutral intermediate model for imported workouts. Both the FIT
 * file parser and the live Garmin Connect sync normalize into this shape, so
 * the rest of the pipeline (dedupe, alias resolution, aggregate building)
 * is shared.
 */

export interface ImportedSet {
  reps: number | null
  weightKg: number | null
  durationSec: number | null
  /** Epoch ms UTC. */
  startTime: number | null
  messageIndex: number | null
}

export interface ImportedExercise {
  /** Garmin exercise category in UPPER_SNAKE (e.g. 'BENCH_PRESS'), or null. */
  garminCategory: string | null
  /** Garmin exercise name in UPPER_SNAKE (e.g. 'BARBELL_BENCH_PRESS'), or null. */
  garminName: string | null
  sets: ImportedSet[]
}

export interface ImportedWorkout {
  garminActivityId: number | null
  /** Epoch ms UTC. */
  startTime: number
  endTime: number | null
  tzOffsetMin: number | null
  name: string | null
  sourceFile: string
  /** SHA-256 of the originating file, for re-import dedupe. */
  fileHash: string
  exercises: ImportedExercise[]
}

export type ImportStatus = 'new' | 'duplicate' | 'possible-duplicate'

export interface ImportPreviewItem {
  sourceFile: string
  startTime: number
  name: string | null
  garminActivityId: number | null
  exerciseCount: number
  setCount: number
  status: ImportStatus
  statusReason: string | null
  /** Garmin exercise keys that don't resolve to a known exercise yet. */
  unresolved: Array<{ category: string | null; name: string | null; setCount: number }>
}

export interface ImportResult {
  imported: number
  skippedDuplicates: number
  /** Count of workout exercises that landed on the Unmapped placeholder. */
  unresolvedExercises: number
}

export interface UnresolvedGroup {
  category: string | null
  name: string | null
  occurrenceCount: number
  setCount: number
  lastSeen: number
}

export interface SyncResult {
  imported: number
  skipped: number
  unresolvedExercises: number
  errors: string[]
}

export interface MissingWeightWorkout {
  workoutId: string
  startTime: number
  name: string | null
  setsMissingWeight: number
}
