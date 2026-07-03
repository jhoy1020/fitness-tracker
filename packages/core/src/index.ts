export type {
  AppApi,
  ApiTransport,
  GoalWithProgress,
  PrEventWithExercise,
} from './api-contract.js'
export { createApiClient, listApiMethods } from './api-contract.js'

export type {
  AliasSource,
  AppSettings,
  Bar,
  EquipmentType,
  Exercise,
  ExerciseAlias,
  ExerciseRecord,
  Goal,
  GoalMetric,
  LastPerformance,
  MuscleGroup,
  Plate,
  ProgressionStateRow,
  RecordType,
  SetSource,
  SetType,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  WorkoutSource,
  WorkoutSummary,
} from './domain/types.js'

export type {
  ExercisePatch,
  ExerciseRepository,
  GoalRepository,
  ImportMetaRepository,
  NewExercise,
  NewGoal,
  RecordsRepository,
  SettingsRepository,
  WorkoutRepository,
} from './domain/repositories.js'

export type {
  ImportPreviewItem,
  ImportResult,
  ImportStatus,
  ImportedExercise,
  ImportedSet,
  ImportedWorkout,
  MissingWeightWorkout,
  UnresolvedGroup,
} from './import/import-model.js'

export {
  DUPLICATE_WINDOW_MS,
  UNMAPPED_EXERCISE_ID,
  buildImportPreview,
  garminAliasKeys,
  resolveImportedExercise,
  toWorkoutAggregate,
  type ImportDeps,
} from './import/import-service.js'

export { newId } from './id.js'
export { KG_PER_LB, formatWeight, fromKg, kgToLb, lbToKg, toKg } from './units.js'
export { E1RM_CROSSOVER_REPS, E1RM_MAX_REPS, estimateOneRepMax } from './analytics/e1rm.js'
export {
  computeExerciseRecords,
  countsForRecords,
  type RecordSetEntry,
} from './analytics/records.js'
export {
  buildSessionSeries,
  linearTrend,
  localDateKey,
  localWeekStartKey,
  trainingCalendar,
  weeklyVolume,
  type CalendarDay,
  type SessionPoint,
  type VolumeSetEntry,
  type WeeklyVolumePoint,
} from './analytics/time-series.js'
export { detectPrEvents, type PrEvent, type PrType } from './analytics/prs.js'
export {
  computeGoalProgress,
  PROJECTION_MIN_POINTS,
  PROJECTION_WINDOW_DAYS,
  type GoalPace,
  type GoalProgress,
} from './analytics/goal-progress.js'
export { closestLoad, nextLoadableKgAbove, roundToLoadableKg, type PlateLoad } from './plates.js'
