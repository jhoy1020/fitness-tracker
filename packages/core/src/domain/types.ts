/** Canonical domain model. All weights are kilograms unless a field says otherwise. */

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'other'

export type MuscleGroup =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'traps'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs'
  | 'obliques'
  | 'full_body'
  | 'other'

export interface Exercise {
  id: string
  name: string
  equipment: EquipmentType
  primaryMuscles: MuscleGroup[]
  secondaryMuscles: MuscleGroup[]
  /** Alternate search terms (e.g. "strict press" for Overhead Press). */
  keywords: string[]
  /** Bodyweight movements are excluded from tonnage; weightKg records ADDED weight only. */
  isBodyweight: boolean
  isCustom: boolean
  forkedFromId: string | null
  notes: string | null
  createdAt: number
  updatedAt: number
}

export type AliasSource = 'builtin' | 'garmin-builtin' | 'user'

export interface ExerciseAlias {
  exerciseId: string
  /** Normalized key, e.g. 'garmin:BENCH_PRESS/BARBELL_BENCH_PRESS' or 'garmin:SQUAT/*'. */
  alias: string
  source: AliasSource
}

export type SetType = 'warmup' | 'working' | 'failure' | 'drop' | 'amrap'
export type WorkoutSource = 'manual' | 'fit-file' | 'garmin-export' | 'garmin-sync'
export type SetSource = 'manual' | 'fit' | 'sync'

export interface WorkoutSet {
  id: string
  setType: SetType
  weightKg: number | null
  reps: number | null
  /** Prescription (from the progression engine) kept beside the actual result. */
  targetWeightKg: number | null
  targetReps: number | null
  rpe: number | null
  isCompleted: boolean
  durationSec: number | null
  /** Epoch ms UTC, when known (Garmin imports). */
  startTime: number | null
  source: SetSource
  garminMessageIndex: number | null
}

export interface WorkoutExercise {
  id: string
  exerciseId: string
  orderIndex: number
  supersetGroupId: string | null
  /** Raw Garmin classification kept verbatim so imports can be re-mapped later. */
  rawGarminCategory: string | null
  rawGarminName: string | null
  notes: string | null
  sets: WorkoutSet[]
}

export interface Workout {
  id: string
  /** Epoch ms UTC. */
  startTime: number
  endTime: number | null
  /** Minutes east of UTC at the time of the workout; used for local-day bucketing. */
  tzOffsetMin: number | null
  name: string | null
  notes: string | null
  source: WorkoutSource
  garminActivityId: number | null
  exercises: WorkoutExercise[]
  createdAt: number
  updatedAt: number
}

export interface WorkoutSummary {
  id: string
  startTime: number
  name: string | null
  source: WorkoutSource
  exerciseCount: number
  setCount: number
  totalVolumeKg: number
}

export interface LastPerformance {
  workoutId: string
  startTime: number
  sets: WorkoutSet[]
}

export type GoalMetric = 'e1rm' | 'weight' | 'reps_at_weight' | 'weekly_volume' | 'rep_scheme'

export interface Goal {
  id: string
  exerciseId: string
  metric: GoalMetric
  /**
   * Interpretation depends on metric: e1rm/weight = target kg;
   * reps_at_weight = target reps; weekly_volume = target kg; rep_scheme =
   * target number of sets.
   */
  targetValue: number
  /** The weight, for reps_at_weight and rep_scheme goals. */
  atWeightKg: number | null
  /** Reps required per set, for rep_scheme goals (e.g. the 5 in 5x5). */
  repsPerSet: number | null
  targetDate: number | null
  startValue: number | null
  startDate: number
  isActive: boolean
  achievedAt: number | null
  createdAt: number
}

export interface ProgressionStateRow {
  exerciseId: string
  scheme: string
  configJson: string
  stateJson: string
  updatedAt: number
}

export type RecordType = 'weight' | 'e1rm' | 'session_volume' | 'rep_max'

export interface ExerciseRecord {
  exerciseId: string
  recordType: RecordType
  /** Populated for rep_max records (1–12). */
  repCount: number | null
  value: number
  weightKg: number | null
  setId: string | null
  workoutId: string
  achievedAt: number
}

export type WeightUnit = 'kg' | 'lb'

export interface Bar {
  id: string
  name: string
  weight: number
  /** Bars and plates keep their native unit; a 45 lb plate must stay exactly 45 lb. */
  unit: WeightUnit
  isDefault: boolean
}

export interface Plate {
  id: string
  weight: number
  unit: WeightUnit
  /** Number of PAIRS available (plates load symmetrically). */
  pairCount: number
}

export interface AppSettings {
  displayUnit: WeightUnit
}
