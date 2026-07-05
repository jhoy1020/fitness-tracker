import type {
  AppSettings,
  Bar,
  Exercise,
  ExerciseAlias,
  ExerciseRecord,
  Goal,
  LastPerformance,
  Plate,
  Workout,
  WorkoutSummary,
} from './types.js'
import type { VolumeSetEntry } from '../analytics/time-series.js'
import type { DoubleProgressionConfig } from '../progression/double-progression.js'
import type { RecordSetEntry } from '../analytics/records.js'
import type { MissingWeightWorkout, UnresolvedGroup } from '../import/import-model.js'

/**
 * Persistence contracts. Defined in core so the domain never depends on a
 * concrete database; @fitness/db implements them with SQLite.
 */

export interface NewExercise {
  name: string
  equipment: Exercise['equipment']
  primaryMuscles: Exercise['primaryMuscles']
  secondaryMuscles: Exercise['secondaryMuscles']
  isBodyweight: boolean
  forkedFromId?: string | null
  notes?: string | null
}

export type ExercisePatch = Partial<NewExercise>

export interface ExerciseRepository {
  list(): Promise<Exercise[]>
  get(id: string): Promise<Exercise | null>
  create(input: NewExercise, opts?: { isCustom?: boolean }): Promise<Exercise>
  update(id: string, patch: ExercisePatch): Promise<Exercise>
  /** Returns the exercise id an alias resolves to, or null. */
  resolveAlias(alias: string): Promise<string | null>
  addAlias(alias: ExerciseAlias): Promise<void>
  listAliases(exerciseId: string): Promise<ExerciseAlias[]>
}

export interface WorkoutRepository {
  listSummaries(opts?: { limit?: number; offset?: number }): Promise<WorkoutSummary[]>
  get(id: string): Promise<Workout | null>
  /** Upserts the whole aggregate (workout + exercises + sets) atomically. */
  save(workout: Workout): Promise<void>
  delete(id: string): Promise<void>
  /** Exercise ids referenced by a workout — used to recompute records after edits. */
  exerciseIdsIn(workoutId: string): Promise<string[]>
  lastPerformance(exerciseId: string, beforeStartTime: number): Promise<LastPerformance | null>
  /** Full scoring history for one exercise, for records/analytics recompute. */
  recordEntries(exerciseId: string): Promise<RecordSetEntry[]>
  findByGarminActivityId(garminActivityId: number): Promise<string | null>
  findNearStartTime(startTime: number, windowMs: number): Promise<Array<{ id: string; startTime: number }>>
  /** Completed sets with workout context; pass exerciseId to scope, omit for all. */
  volumeEntries(exerciseId?: string): Promise<VolumeSetEntry[]>
  /** Exercises that actually have logged sets. */
  exerciseIdsWithSets(): Promise<string[]>
}

export interface NewGoal {
  exerciseId: string
  metric: Goal['metric']
  targetValue: number
  atWeightKg?: number | null
  repsPerSet?: number | null
  targetDate?: number | null
  startValue?: number | null
}

export interface ProgressionConfigRepository {
  /** Stored per-exercise override, or null to use defaults. */
  get(exerciseId: string): Promise<DoubleProgressionConfig | null>
  set(exerciseId: string, config: DoubleProgressionConfig): Promise<void>
}

export interface GoalRepository {
  list(opts?: { activeOnly?: boolean }): Promise<Goal[]>
  create(input: NewGoal & { startValue: number | null; startDate: number }): Promise<Goal>
  update(id: string, patch: Partial<Pick<Goal, 'targetValue' | 'targetDate' | 'isActive' | 'achievedAt'>>): Promise<Goal>
  delete(id: string): Promise<void>
}

export interface ImportMetaRepository {
  isFileImported(fileHash: string): Promise<boolean>
  recordFile(fileHash: string, filename: string, workoutIds: string[]): Promise<void>
  /** Garmin exercise keys currently attached to the Unmapped placeholder. */
  unresolvedGroups(): Promise<UnresolvedGroup[]>
  /** Rewrites past workout exercises with this raw Garmin key to a new exercise. */
  remapPast(
    category: string | null,
    name: string | null,
    exerciseId: string,
  ): Promise<{ count: number; previousExerciseIds: string[] }>
  missingWeightWorkouts(): Promise<MissingWeightWorkout[]>
}

export interface RecordsRepository {
  replaceForExercise(exerciseId: string, records: ExerciseRecord[]): Promise<void>
  listForExercise(exerciseId: string): Promise<ExerciseRecord[]>
}

export interface SettingsRepository {
  getSettings(): Promise<AppSettings>
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  listBars(): Promise<Bar[]>
  saveBars(bars: Bar[]): Promise<void>
  listPlates(): Promise<Plate[]>
  savePlates(plates: Plate[]): Promise<void>
}
