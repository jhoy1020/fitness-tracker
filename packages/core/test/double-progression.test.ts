import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DOUBLE_PROGRESSION,
  runDoubleProgression,
  type DoubleProgressionConfig,
  type ProgressionSession,
} from '../src/progression/double-progression.js'
import { checkPlateau } from '../src/progression/plateau.js'
import type { SessionPoint } from '../src/analytics/time-series.js'

const DAY = 86_400_000
const config: DoubleProgressionConfig = { ...DEFAULT_DOUBLE_PROGRESSION, incrementKg: 2.5 }

let sessionCounter = 0
function session(weightKg: number, reps: number[], startTime?: number): ProgressionSession {
  sessionCounter++
  return {
    workoutId: `w${sessionCounter}`,
    startTime: startTime ?? sessionCounter * 3 * DAY,
    sets: reps.map((r) => ({ setType: 'working' as const, weightKg, reps: r })),
  }
}

describe('runDoubleProgression', () => {
  it('gives no prescription without history', () => {
    const result = runDoubleProgression(config, [])
    expect(result.prescription).toBeNull()
  })

  it('baselines from the first session and prescribes the same weight', () => {
    const result = runDoubleProgression(config, [session(100, [12, 10, 8])])
    expect(result.prescription).toMatchObject({ weightKg: 100, sets: 3, repsMin: 8, repsMax: 12 })
    expect(result.lastEvent).toBe('start')
  })

  it('increases weight after topping the rep range on all target sets', () => {
    const result = runDoubleProgression(config, [
      session(100, [10, 9, 8]),
      session(100, [12, 12, 12]),
    ])
    expect(result.prescription!.weightKg).toBe(102.5)
    expect(result.lastEvent).toBe('increase')
  })

  it('holds and asks for more reps while inside the range', () => {
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]), // baseline session — only establishes 100
      session(102.5, [10, 9, 8]),
    ])
    expect(result.prescription!.weightKg).toBe(102.5)
    expect(result.lastEvent).toBe('hold')
    expect(result.explanation[0]).toContain('add reps')
  })

  it('deloads after two consecutive sessions below the rep minimum', () => {
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]),
      session(102.5, [7, 6, 5]),
      session(102.5, [7, 6, 5]),
    ])
    // 102.5 * 0.9 = 92.25
    expect(result.prescription!.weightKg).toBeCloseTo(92.25, 6)
    expect(result.lastEvent).toBe('deload')
  })

  it('a good session resets the failure counter', () => {
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]),
      session(102.5, [7, 6, 5]), // failure 1
      session(102.5, [10, 9, 9]), // recovers
      session(102.5, [7, 6, 5]), // failure 1 again — no deload
    ])
    expect(result.lastEvent).toBe('hold')
    expect(result.prescription!.weightKg).toBe(102.5)
    expect(result.state.consecutiveFailures).toBe(1)
  })

  it('follows the user when they jump ahead of the prescription', () => {
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]),
      session(110, [12, 12, 12]), // user skipped ahead and topped the range
    ])
    expect(result.prescription!.weightKg).toBe(112.5)
  })

  it('rounds prescriptions with the injected plate rounder', () => {
    const roundTo5 = (kg: number) => Math.round(kg / 5) * 5
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]),
      session(100, [12, 12, 12]),
    ])
    const rounded = runDoubleProgression(
      config,
      [session(100, [12, 12, 12]), session(100, [12, 12, 12])],
      roundTo5,
    )
    expect(result.prescription!.weightKg).toBe(102.5)
    // 102.5 rounds to 100 which is not an increase → bumps by the raw increment.
    expect(rounded.prescription!.weightKg).toBe(105)
  })

  it('replay is deterministic: same history, same output', () => {
    const history = [
      session(100, [12, 12, 12]),
      session(102.5, [9, 9, 8]),
      session(102.5, [12, 12, 12]),
    ]
    const a = runDoubleProgression(config, history)
    const b = runDoubleProgression(config, [...history].reverse()) // order-independent
    expect(a).toEqual(b)
    expect(a.prescription!.weightKg).toBe(105)
  })

  it('ignores warmups and weightless sets when judging', () => {
    const result = runDoubleProgression(config, [
      session(100, [12, 12, 12]),
      {
        workoutId: 'wx',
        startTime: 99 * DAY,
        sets: [
          { setType: 'warmup', weightKg: 60, reps: 15 },
          { setType: 'working', weightKg: 100, reps: 12 },
          { setType: 'working', weightKg: 100, reps: 12 },
          { setType: 'working', weightKg: 100, reps: 12 },
          { setType: 'working', weightKg: null, reps: 20 },
        ],
      },
    ])
    expect(result.lastEvent).toBe('increase')
  })
})

describe('checkPlateau', () => {
  function points(e1rms: number[], daysApart = 5): SessionPoint[] {
    return e1rms.map((value, i) => ({
      workoutId: `w${i}`,
      startTime: i * daysApart * DAY,
      topSetWeightKg: value,
      bestE1rmKg: value,
      volumeKg: 1000,
    }))
  }

  it('flags a flat trend across enough sessions and time', () => {
    const check = checkPlateau(points([120, 120, 120.1, 120, 120.2, 120.2]))
    expect(check.plateaued).toBe(true)
    expect(check.message).toContain('flat')
  })

  it('flags a declining trend with a deload suggestion', () => {
    const check = checkPlateau(points([120, 119, 118, 117, 116, 115]))
    expect(check.plateaued).toBe(true)
    expect(check.message).toContain('falling')
  })

  it('does not flag steady progress', () => {
    const check = checkPlateau(points([120, 121, 122, 123, 124, 125]))
    expect(check.plateaued).toBe(false)
  })

  it('needs enough sessions and time span', () => {
    expect(checkPlateau(points([120, 120, 120])).plateaued).toBe(false)
    // 6 sessions but only 10 days apart total (2 days each) — too short.
    expect(checkPlateau(points([120, 120, 120, 120, 120, 120], 2)).plateaued).toBe(false)
  })
})
