import { describe, expect, it } from 'vitest'
import type { RecordSetEntry } from '../src/analytics/records.js'
import {
  buildSessionSeries,
  linearTrend,
  localWeekStartKey,
  trainingCalendar,
  weeklyVolume,
  type VolumeSetEntry,
} from '../src/analytics/time-series.js'

const DAY = 86_400_000

function entry(partial: Partial<RecordSetEntry> & Pick<RecordSetEntry, 'setId'>): RecordSetEntry {
  return { workoutId: 'w1', achievedAt: 1000, setType: 'working', weightKg: 100, reps: 5, ...partial }
}

function volumeEntry(partial: Partial<VolumeSetEntry>): VolumeSetEntry {
  return {
    exerciseId: 'ex',
    workoutId: 'w1',
    achievedAt: Date.UTC(2026, 5, 3, 12), // Wednesday June 3 2026
    tzOffsetMin: 0,
    setType: 'working',
    weightKg: 100,
    reps: 5,
    ...partial,
  }
}

describe('buildSessionSeries', () => {
  it('summarizes sessions chronologically with top set, best e1RM, and volume', () => {
    const series = buildSessionSeries([
      entry({ setId: 's1', workoutId: 'w2', achievedAt: 2000, weightKg: 105, reps: 3 }),
      entry({ setId: 's2', workoutId: 'w1', achievedAt: 1000, weightKg: 100, reps: 5 }),
      entry({ setId: 's3', workoutId: 'w1', achievedAt: 1000, weightKg: 90, reps: 8 }),
      entry({ setId: 's4', workoutId: 'w1', achievedAt: 1000, setType: 'warmup', weightKg: 60, reps: 10 }),
    ])
    expect(series.map((s) => s.workoutId)).toEqual(['w1', 'w2'])
    const first = series[0]!
    expect(first.topSetWeightKg).toBe(100)
    expect(first.volumeKg).toBe(100 * 5 + 90 * 8) // warmup excluded
    expect(first.bestE1rmKg).toBeCloseTo(114, 6) // Epley 90x8 beats Brzycki 100x5 (112.5)
  })
})

describe('week bucketing', () => {
  it('buckets by LOCAL Monday, respecting the stored timezone offset', () => {
    // Sunday 23:30 local in UTC-5 is Monday 04:30 UTC — must land in the
    // week of the local Sunday (previous Monday), not the UTC Monday.
    const utc = Date.UTC(2026, 5, 8, 4, 30) // Mon Jun 8 2026 04:30 UTC
    expect(localWeekStartKey(utc, -300)).toBe('2026-06-01') // local Sun Jun 7 → week of Jun 1
    expect(localWeekStartKey(utc, 0)).toBe('2026-06-08')
  })

  it('aggregates weekly volume excluding warmups', () => {
    const weeks = weeklyVolume([
      volumeEntry({}),
      volumeEntry({ weightKg: 50, reps: 10 }),
      volumeEntry({ setType: 'warmup', weightKg: 40, reps: 10 }),
      volumeEntry({ achievedAt: Date.UTC(2026, 5, 10, 12) }), // next week
    ])
    expect(weeks).toHaveLength(2)
    expect(weeks[0]).toMatchObject({ weekStart: '2026-06-01', volumeKg: 1000, setCount: 2 })
    expect(weeks[1]).toMatchObject({ weekStart: '2026-06-08', volumeKg: 500 })
  })
})

describe('trainingCalendar', () => {
  it('counts sets per local day', () => {
    const days = trainingCalendar([
      volumeEntry({}),
      volumeEntry({}),
      volumeEntry({ achievedAt: Date.UTC(2026, 5, 4, 12) }),
    ])
    expect(days).toEqual([
      { date: '2026-06-03', setCount: 2 },
      { date: '2026-06-04', setCount: 1 },
    ])
  })
})

describe('linearTrend', () => {
  it('fits a slope in value per day', () => {
    const trend = linearTrend([
      { t: 0, value: 100 },
      { t: 10 * DAY, value: 110 },
      { t: 20 * DAY, value: 120 },
    ])
    expect(trend).not.toBeNull()
    expect(trend!.slopePerDay).toBeCloseTo(1, 9)
    expect(trend!.valueAt(30 * DAY)).toBeCloseTo(130, 9)
  })

  it('returns null for degenerate inputs', () => {
    expect(linearTrend([])).toBeNull()
    expect(linearTrend([{ t: 0, value: 1 }])).toBeNull()
    expect(
      linearTrend([
        { t: 5, value: 1 },
        { t: 5, value: 2 },
      ]),
    ).toBeNull()
  })
})
