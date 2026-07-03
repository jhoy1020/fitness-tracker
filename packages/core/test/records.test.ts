import { describe, expect, it } from 'vitest'
import { computeExerciseRecords, type RecordSetEntry } from '../src/analytics/records.js'

function entry(partial: Partial<RecordSetEntry> & Pick<RecordSetEntry, 'setId'>): RecordSetEntry {
  return {
    workoutId: 'w1',
    achievedAt: 1000,
    setType: 'working',
    weightKg: 100,
    reps: 5,
    ...partial,
  }
}

describe('computeExerciseRecords', () => {
  it('returns no records for empty history', () => {
    expect(computeExerciseRecords('ex', [])).toEqual([])
  })

  it('ignores warmups and weightless sets', () => {
    const records = computeExerciseRecords('ex', [
      entry({ setId: 's1', setType: 'warmup', weightKg: 200 }),
      entry({ setId: 's2', weightKg: null }),
    ])
    expect(records).toEqual([])
  })

  it('finds weight, e1rm, and session volume records', () => {
    const records = computeExerciseRecords('ex', [
      entry({ setId: 's1', workoutId: 'w1', achievedAt: 1, weightKg: 100, reps: 5 }),
      entry({ setId: 's2', workoutId: 'w1', achievedAt: 1, weightKg: 100, reps: 5 }),
      entry({ setId: 's3', workoutId: 'w2', achievedAt: 2, weightKg: 110, reps: 1 }),
    ])

    const weight = records.find((r) => r.recordType === 'weight')
    expect(weight?.value).toBe(110)
    expect(weight?.setId).toBe('s3')

    // e1RM: 100x5 Brzycki = 112.5 beats 110x1 = 110
    const e1rm = records.find((r) => r.recordType === 'e1rm')
    expect(e1rm?.value).toBeCloseTo(112.5, 6)
    expect(e1rm?.setId).toBe('s1')

    // Session volume: w1 = 2 * 500 = 1000 beats w2 = 110
    const volume = records.find((r) => r.recordType === 'session_volume')
    expect(volume?.value).toBe(1000)
    expect(volume?.workoutId).toBe('w1')
  })

  it('builds the rep-max table, letting higher-rep sets qualify for lower rep counts', () => {
    const records = computeExerciseRecords('ex', [
      entry({ setId: 's1', weightKg: 120, reps: 1 }),
      entry({ setId: 's2', weightKg: 100, reps: 8 }),
    ])
    const repMax = (n: number) =>
      records.find((r) => r.recordType === 'rep_max' && r.repCount === n)

    expect(repMax(1)?.value).toBe(120) // the single
    expect(repMax(2)?.value).toBe(100) // 8-rep set covers 2..8
    expect(repMax(8)?.value).toBe(100)
    expect(repMax(9)).toBeUndefined() // nothing proven at 9+ reps
  })

  it('drops a record when the supporting set is edited away (recompute semantics)', () => {
    const history = [
      entry({ setId: 's1', weightKg: 140, reps: 1 }),
      entry({ setId: 's2', weightKg: 100, reps: 5 }),
    ]
    const before = computeExerciseRecords('ex', history)
    expect(before.find((r) => r.recordType === 'weight')?.value).toBe(140)

    const after = computeExerciseRecords('ex', history.slice(1))
    expect(after.find((r) => r.recordType === 'weight')?.value).toBe(100)
  })
})
