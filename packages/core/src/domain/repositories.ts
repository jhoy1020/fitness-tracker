import type {
  AppSettings,
  Bar,
  Exercise,
  ExerciseAlias,
  ExerciseRecord,
  LastPerformance,
  Plate,
  Workout,
  WorkoutSummary,
} from './types.js'
import type { RecordSetEntry } from '../analytics/records.js'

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
