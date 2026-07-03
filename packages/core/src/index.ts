export type { AppApi, ApiTransport } from './api-contract.js'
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
  NewExercise,
  RecordsRepository,
  SettingsRepository,
  WorkoutRepository,
} from './domain/repositories.js'

export { newId } from './id.js'
export { KG_PER_LB, formatWeight, fromKg, kgToLb, lbToKg, toKg } from './units.js'
export { E1RM_CROSSOVER_REPS, E1RM_MAX_REPS, estimateOneRepMax } from './analytics/e1rm.js'
export {
  computeExerciseRecords,
  countsForRecords,
  type RecordSetEntry,
} from './analytics/records.js'
export { closestLoad, nextLoadableKgAbove, roundToLoadableKg, type PlateLoad } from './plates.js'
