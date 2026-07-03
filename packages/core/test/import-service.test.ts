import { describe, expect, it } from 'vitest'
import type { ImportedWorkout } from '../src/import/import-model.js'
import {
  buildImportPreview,
  resolveImportedExercise,
  toWorkoutAggregate,
  UNMAPPED_EXERCISE_ID,
  type ImportDeps,
} from '../src/import/import-service.js'

function imported(partial?: Partial<ImportedWorkout>): ImportedWorkout {
  return {
    garminActivityId: null,
    startTime: 1_700_000_000_000,
    endTime: null,
    tzOffsetMin: null,
    name: null,
    sourceFile: 'a.fit',
    fileHash: 'hash-a',
    exercises: [
      {
        garminCategory: 'BENCH_PRESS',
        garminName: 'BARBELL_BENCH_PRESS',
        sets: [{ reps: 10, weightKg: 60, durationSec: null, startTime: null, messageIndex: 0 }],
      },
    ],
    ...partial,
  }
}

function deps(overrides?: Partial<ImportDeps>): ImportDeps {
  return {
    resolveAlias: async () => null,
    findWorkoutByGarminActivityId: async () => null,
    isFileImported: async () => false,
    findWorkoutsNear: async () => [],
    ...overrides,
  }
}

describe('resolveImportedExercise', () => {
  it('prefers the exact alias, then the category fallback, then Unmapped', async () => {
    const aliases = new Map([
      ['garmin:BENCH_PRESS/BARBELL_BENCH_PRESS', 'ex-bench'],
      ['garmin:SQUAT/*', 'ex-squat'],
    ])
    const resolve = async (key: string) => aliases.get(key) ?? null

    await expect(
      resolveImportedExercise(
        { garminCategory: 'BENCH_PRESS', garminName: 'BARBELL_BENCH_PRESS', sets: [] },
        resolve,
      ),
    ).resolves.toBe('ex-bench')

    await expect(
      resolveImportedExercise(
        { garminCategory: 'SQUAT', garminName: 'SOMETHING_NEW', sets: [] },
        resolve,
      ),
    ).resolves.toBe('ex-squat')

    await expect(
      resolveImportedExercise({ garminCategory: 'ROW', garminName: null, sets: [] }, resolve),
    ).resolves.toBe(UNMAPPED_EXERCISE_ID)

    await expect(
      resolveImportedExercise({ garminCategory: 'UNKNOWN', garminName: null, sets: [] }, resolve),
    ).resolves.toBe(UNMAPPED_EXERCISE_ID)
  })
})

describe('buildImportPreview', () => {
  it('classifies by garmin activity id, file hash, and start-time proximity', async () => {
    const byActivity = await buildImportPreview(
      [imported({ garminActivityId: 42 })],
      deps({ findWorkoutByGarminActivityId: async () => 'existing' }),
    )
    expect(byActivity[0]!.status).toBe('duplicate')

    const byHash = await buildImportPreview([imported()], deps({ isFileImported: async () => true }))
    expect(byHash[0]!.status).toBe('duplicate')

    const byTime = await buildImportPreview(
      [imported()],
      deps({ findWorkoutsNear: async () => [{ id: 'w', startTime: 1_700_000_050_000 }] }),
    )
    expect(byTime[0]!.status).toBe('possible-duplicate')

    const fresh = await buildImportPreview([imported()], deps())
    expect(fresh[0]!.status).toBe('new')
    expect(fresh[0]!.unresolved).toHaveLength(1)
  })
})

describe('toWorkoutAggregate', () => {
  it('builds a persistable workout with resolved and unmapped exercises', async () => {
    const workout = await toWorkoutAggregate(
      imported({
        exercises: [
          {
            garminCategory: 'BENCH_PRESS',
            garminName: 'BARBELL_BENCH_PRESS',
            sets: [{ reps: 10, weightKg: 60, durationSec: 40, startTime: null, messageIndex: 3 }],
          },
          {
            garminCategory: 'UNKNOWN',
            garminName: null,
            sets: [{ reps: 12, weightKg: null, durationSec: null, startTime: null, messageIndex: 4 }],
          },
        ],
      }),
      'fit-file',
      async (key) => (key === 'garmin:BENCH_PRESS/BARBELL_BENCH_PRESS' ? 'ex-bench' : null),
    )

    expect(workout.source).toBe('fit-file')
    expect(workout.exercises).toHaveLength(2)
    expect(workout.exercises[0]!.exerciseId).toBe('ex-bench')
    expect(workout.exercises[0]!.rawGarminCategory).toBe('BENCH_PRESS')
    expect(workout.exercises[0]!.sets[0]).toMatchObject({
      weightKg: 60,
      reps: 10,
      source: 'fit',
      garminMessageIndex: 3,
    })
    expect(workout.exercises[1]!.exerciseId).toBe(UNMAPPED_EXERCISE_ID)
    expect(workout.exercises[1]!.sets[0]!.weightKg).toBeNull()
  })
})
