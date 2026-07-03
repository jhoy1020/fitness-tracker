import { newId } from '../id.js'
import type { Workout } from '../domain/types.js'
import type {
  ImportedExercise,
  ImportedWorkout,
  ImportPreviewItem,
  ImportStatus,
} from './import-model.js'

/** Reserved exercise that unresolvable imports attach to. Data is never dropped. */
export const UNMAPPED_EXERCISE_ID = 'unmapped'

/** Two workouts starting within this window are flagged as possible duplicates. */
export const DUPLICATE_WINDOW_MS = 3 * 60 * 1000

export interface ImportDeps {
  resolveAlias(alias: string): Promise<string | null>
  findWorkoutByGarminActivityId(garminActivityId: number): Promise<string | null>
  isFileImported(fileHash: string): Promise<boolean>
  findWorkoutsNear(startTime: number, windowMs: number): Promise<Array<{ id: string; startTime: number }>>
}

export function garminAliasKeys(exercise: ImportedExercise): string[] {
  const category = exercise.garminCategory
  if (!category || category === 'UNKNOWN') return []
  const keys: string[] = []
  if (exercise.garminName) keys.push(`garmin:${category}/${exercise.garminName}`)
  keys.push(`garmin:${category}/*`)
  return keys
}

/** Resolves an imported exercise to a canonical exercise id, or the Unmapped placeholder. */
export async function resolveImportedExercise(
  exercise: ImportedExercise,
  resolveAlias: ImportDeps['resolveAlias'],
): Promise<string> {
  for (const key of garminAliasKeys(exercise)) {
    const id = await resolveAlias(key)
    if (id) return id
  }
  return UNMAPPED_EXERCISE_ID
}

async function classify(
  workout: ImportedWorkout,
  deps: ImportDeps,
): Promise<{ status: ImportStatus; reason: string | null }> {
  if (workout.garminActivityId !== null) {
    const existing = await deps.findWorkoutByGarminActivityId(workout.garminActivityId)
    if (existing) return { status: 'duplicate', reason: 'Garmin activity already imported' }
  }
  if (await deps.isFileImported(workout.fileHash)) {
    return { status: 'duplicate', reason: 'File already imported' }
  }
  const near = await deps.findWorkoutsNear(workout.startTime, DUPLICATE_WINDOW_MS)
  if (near.length > 0) {
    return {
      status: 'possible-duplicate',
      reason: 'An existing workout starts at almost the same time',
    }
  }
  return { status: 'new', reason: null }
}

export async function buildImportPreview(
  workouts: ImportedWorkout[],
  deps: ImportDeps,
): Promise<ImportPreviewItem[]> {
  const items: ImportPreviewItem[] = []
  for (const workout of workouts) {
    const { status, reason } = await classify(workout, deps)
    const unresolved: ImportPreviewItem['unresolved'] = []
    for (const exercise of workout.exercises) {
      const resolved = await resolveImportedExercise(exercise, deps.resolveAlias)
      if (resolved === UNMAPPED_EXERCISE_ID) {
        const existing = unresolved.find(
          (u) => u.category === exercise.garminCategory && u.name === exercise.garminName,
        )
        if (existing) existing.setCount += exercise.sets.length
        else
          unresolved.push({
            category: exercise.garminCategory,
            name: exercise.garminName,
            setCount: exercise.sets.length,
          })
      }
    }
    items.push({
      sourceFile: workout.sourceFile,
      startTime: workout.startTime,
      name: workout.name,
      garminActivityId: workout.garminActivityId,
      exerciseCount: workout.exercises.length,
      setCount: workout.exercises.reduce((n, e) => n + e.sets.length, 0),
      status,
      statusReason: reason,
      unresolved,
    })
  }
  return items
}

/** Converts an imported workout into a persistable Workout aggregate. */
export async function toWorkoutAggregate(
  imported: ImportedWorkout,
  source: Workout['source'],
  resolveAlias: ImportDeps['resolveAlias'],
): Promise<Workout> {
  const now = Date.now()
  const exercises = []
  for (let i = 0; i < imported.exercises.length; i++) {
    const exercise = imported.exercises[i]!
    const exerciseId = await resolveImportedExercise(exercise, resolveAlias)
    exercises.push({
      id: newId(),
      exerciseId,
      orderIndex: i,
      supersetGroupId: null,
      rawGarminCategory: exercise.garminCategory,
      rawGarminName: exercise.garminName,
      notes: null,
      sets: exercise.sets.map((set) => ({
        id: newId(),
        setType: 'working' as const,
        weightKg: set.weightKg,
        reps: set.reps,
        targetWeightKg: null,
        targetReps: null,
        rpe: null,
        isCompleted: true,
        durationSec: set.durationSec,
        startTime: set.startTime,
        source: 'fit' as const,
        garminMessageIndex: set.messageIndex,
      })),
    })
  }
  return {
    id: newId(),
    startTime: imported.startTime,
    endTime: imported.endTime,
    tzOffsetMin: imported.tzOffsetMin,
    name: imported.name,
    notes: null,
    source,
    garminActivityId: imported.garminActivityId,
    exercises,
    createdAt: now,
    updatedAt: now,
  }
}
