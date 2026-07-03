import { describe, expect, it } from 'vitest'
import { parseFitBuffer, toUpperSnake } from '../src/fit-import.js'
import { encodeStrengthFit } from './fixtures.js'

const START = new Date('2026-06-01T15:00:00Z')

describe('toUpperSnake', () => {
  it('converts camelCase profile enums to Garmin UPPER_SNAKE', () => {
    expect(toUpperSnake('benchPress')).toBe('BENCH_PRESS')
    expect(toUpperSnake('barbellBenchPress')).toBe('BARBELL_BENCH_PRESS')
    expect(toUpperSnake('unknown')).toBe('UNKNOWN')
  })
})

describe('parseFitBuffer', () => {
  it('parses sets with category, subtype, reps, and weight', () => {
    const bytes = encodeStrengthFit({
      start: START,
      tzOffsetHours: -5,
      sets: [
        { category: 'benchPress', subtype: 1, reps: 10, weightKg: 60, startOffsetSec: 0 },
        { category: 'benchPress', subtype: 1, reps: 8, weightKg: 62.5, startOffsetSec: 120 },
      ],
    })
    const { workout, notStrength } = parseFitBuffer(bytes, 'test.fit', 'hash1')

    expect(notStrength).toBe(false)
    expect(workout).not.toBeNull()
    expect(workout!.startTime).toBe(START.getTime())
    expect(workout!.tzOffsetMin).toBe(-300)
    expect(workout!.exercises).toHaveLength(1)

    const exercise = workout!.exercises[0]!
    expect(exercise.garminCategory).toBe('BENCH_PRESS')
    expect(exercise.garminName).toBe('BARBELL_BENCH_PRESS')
    expect(exercise.sets).toHaveLength(2)
    expect(exercise.sets[0]).toMatchObject({ reps: 10, weightKg: 60 })
    expect(exercise.sets[1]).toMatchObject({ reps: 8, weightKg: 62.5 })
  })

  it('groups contiguous category runs into separate exercises', () => {
    const bytes = encodeStrengthFit({
      start: START,
      sets: [
        { category: 'benchPress', subtype: 1, reps: 10, weightKg: 60, startOffsetSec: 0 },
        { category: 'squat', reps: 5, weightKg: 100, startOffsetSec: 300 },
        { category: 'squat', reps: 5, weightKg: 100, startOffsetSec: 500 },
        { category: 'benchPress', subtype: 1, reps: 6, weightKg: 65, startOffsetSec: 800 },
      ],
    })
    const { workout } = parseFitBuffer(bytes, 'test.fit', 'hash1')

    // Bench → squat → bench again = 3 exercise blocks (contiguous runs).
    expect(workout!.exercises.map((e) => e.garminCategory)).toEqual([
      'BENCH_PRESS',
      'SQUAT',
      'BENCH_PRESS',
    ])
    expect(workout!.exercises[1]!.sets).toHaveLength(2)
  })

  it('drops rest sets and tolerates missing weight/category', () => {
    const bytes = encodeStrengthFit({
      start: START,
      sets: [
        { category: 'curl', reps: 12, startOffsetSec: 0 }, // no weight recorded
        { setType: 'rest', startOffsetSec: 40, durationSec: 90 },
        { reps: 9, weightKg: 20, startOffsetSec: 130 }, // no category at all
      ],
    })
    const { workout } = parseFitBuffer(bytes, 'test.fit', 'hash1')

    expect(workout!.exercises).toHaveLength(2)
    expect(workout!.exercises[0]!.garminCategory).toBe('CURL')
    expect(workout!.exercises[0]!.sets[0]!.weightKg).toBeNull()
    expect(workout!.exercises[0]!.sets[0]!.reps).toBe(12)
    expect(workout!.exercises[1]!.garminCategory).toBeNull()
    expect(workout!.exercises[1]!.sets[0]!.weightKg).toBe(20)
  })

  it('flags non-strength files instead of throwing', () => {
    const bytes = encodeStrengthFit({ start: START, sets: [] })
    const { workout, notStrength } = parseFitBuffer(bytes, 'run.fit', 'hash1')
    expect(workout).toBeNull()
    expect(notStrength).toBe(true)
  })
})
