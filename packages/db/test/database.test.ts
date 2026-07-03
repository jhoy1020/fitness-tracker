import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newId, type Workout } from '@fitness/core'
import { openDatabase, type AppDatabase } from '../src/index.js'

let dir: string
let db: AppDatabase

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fitness-db-test-'))
  db = openDatabase(join(dir, 'test.db'))
})

afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

function makeWorkout(exerciseId: string, startTime: number, weightKg: number): Workout {
  const now = Date.now()
  return {
    id: newId(),
    startTime,
    endTime: null,
    tzOffsetMin: -300,
    name: 'Test session',
    notes: null,
    source: 'manual',
    garminActivityId: null,
    createdAt: now,
    updatedAt: now,
    exercises: [
      {
        id: newId(),
        exerciseId,
        orderIndex: 0,
        supersetGroupId: null,
        rawGarminCategory: null,
        rawGarminName: null,
        notes: null,
        sets: [
          {
            id: newId(),
            setType: 'working',
            weightKg,
            reps: 5,
            targetWeightKg: null,
            targetReps: null,
            rpe: 8,
            isCompleted: true,
            durationSec: null,
            startTime: null,
            source: 'manual',
            garminMessageIndex: null,
          },
        ],
      },
    ],
  }
}

describe('openDatabase', () => {
  it('migrates and seeds the exercise library, bars, and plates', async () => {
    const exercises = await db.exercises.list()
    expect(exercises.length).toBeGreaterThan(50)
    expect(exercises.some((e) => e.name === 'Barbell Bench Press')).toBe(true)

    expect(await db.settings.listBars()).toHaveLength(2)
    expect((await db.settings.listPlates()).length).toBeGreaterThan(3)
    expect((await db.settings.getSettings()).displayUnit).toBe('lb')
  })

  it('resolves seeded garmin aliases', async () => {
    const id = await db.exercises.resolveAlias('garmin:BENCH_PRESS/BARBELL_BENCH_PRESS')
    expect(id).not.toBeNull()
    const exercise = await db.exercises.get(id!)
    expect(exercise?.name).toBe('Barbell Bench Press')

    // Category fallback
    const fallback = await db.exercises.resolveAlias('garmin:SQUAT/*')
    const squat = await db.exercises.get(fallback!)
    expect(squat?.name).toBe('Barbell Back Squat')
  })

  it('user aliases replace builtin ones', async () => {
    const custom = await db.exercises.create({
      name: 'My Special Press',
      equipment: 'barbell',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      isBodyweight: false,
    })
    await db.exercises.addAlias({
      exerciseId: custom.id,
      alias: 'garmin:BENCH_PRESS/BARBELL_BENCH_PRESS',
      source: 'user',
    })
    expect(await db.exercises.resolveAlias('garmin:BENCH_PRESS/BARBELL_BENCH_PRESS')).toBe(custom.id)
  })
})

describe('workout aggregate save/load', () => {
  it('round-trips a workout with exercises and sets', async () => {
    const [bench] = (await db.exercises.list()).filter((e) => e.name === 'Barbell Bench Press')
    const workout = makeWorkout(bench!.id, 1_700_000_000_000, 100)
    await db.workouts.save(workout)

    const loaded = await db.workouts.get(workout.id)
    expect(loaded).not.toBeNull()
    expect(loaded!.exercises).toHaveLength(1)
    expect(loaded!.exercises[0]!.sets[0]!.weightKg).toBe(100)
    expect(loaded!.tzOffsetMin).toBe(-300)

    const summaries = await db.workouts.listSummaries()
    expect(summaries).toHaveLength(1)
    expect(summaries[0]!.setCount).toBe(1)
    expect(summaries[0]!.totalVolumeKg).toBe(500)
  })

  it('re-saving replaces children instead of duplicating', async () => {
    const [bench] = (await db.exercises.list()).filter((e) => e.name === 'Barbell Bench Press')
    const workout = makeWorkout(bench!.id, 1_700_000_000_000, 100)
    await db.workouts.save(workout)
    workout.exercises[0]!.sets[0]!.weightKg = 105
    await db.workouts.save(workout)

    const loaded = await db.workouts.get(workout.id)
    expect(loaded!.exercises[0]!.sets).toHaveLength(1)
    expect(loaded!.exercises[0]!.sets[0]!.weightKg).toBe(105)
  })

  it('delete cascades and lastPerformance finds the prior session', async () => {
    const [bench] = (await db.exercises.list()).filter((e) => e.name === 'Barbell Bench Press')
    const first = makeWorkout(bench!.id, 1_700_000_000_000, 100)
    const second = makeWorkout(bench!.id, 1_700_100_000_000, 105)
    await db.workouts.save(first)
    await db.workouts.save(second)

    const last = await db.workouts.lastPerformance(bench!.id, second.startTime)
    expect(last?.workoutId).toBe(first.id)
    expect(last?.sets[0]!.weightKg).toBe(100)

    await db.workouts.delete(first.id)
    expect(await db.workouts.get(first.id)).toBeNull()
    expect(await db.workouts.lastPerformance(bench!.id, second.startTime)).toBeNull()
  })
})

describe('records recompute', () => {
  it('computes and updates records from workout history', async () => {
    const [bench] = (await db.exercises.list()).filter((e) => e.name === 'Barbell Bench Press')
    const workout = makeWorkout(bench!.id, 1_700_000_000_000, 100)
    await db.workouts.save(workout)
    await db.recomputeRecords([bench!.id])

    const records = await db.records.listForExercise(bench!.id)
    const weight = records.find((r) => r.recordType === 'weight')
    expect(weight?.value).toBe(100)
    // Brzycki 100x5 = 112.5
    expect(records.find((r) => r.recordType === 'e1rm')?.value).toBeCloseTo(112.5, 6)

    await db.workouts.delete(workout.id)
    await db.recomputeRecords([bench!.id])
    expect(await db.records.listForExercise(bench!.id)).toHaveLength(0)
  })
})
