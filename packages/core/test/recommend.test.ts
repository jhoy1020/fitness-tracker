import { describe, expect, it } from 'vitest'
import { recommendNext, type RecommendConfig, type RecSession } from '../src/progression/recommend.js'
import { lbToKg } from '../src/units.js'

const DAY = 86_400_000
const NOW = 400 * DAY

const fiveByFive: RecommendConfig = {
  targetSets: 5,
  repsMin: 5,
  repsMax: 5,
  incrementKg: lbToKg(5),
  goalWeightKg: lbToKg(225),
}

/** A session of N sets of `reps` at `lb`, plus optional warmups. */
function session(daysAgo: number, lb: number, reps: number, sets: number): RecSession {
  return {
    workoutId: `w${daysAgo}`,
    startTime: NOW - daysAgo * DAY,
    sets: Array.from({ length: sets }, () => ({
      setType: 'working' as const,
      weightKg: lbToKg(lb),
      reps,
    })),
  }
}

const round5lb = (kg: number) => lbToKg(Math.round(kg / lbToKg(1) / 5) * 5)

describe('recommendNext', () => {
  it('bases the suggestion on recent proven working weight, not full history', () => {
    // A year of climbing history, but recently working 5x5 @ 195.
    const history: RecSession[] = [
      session(300, 135, 5, 5),
      session(200, 155, 5, 5),
      session(120, 175, 5, 5),
      session(20, 195, 5, 5), // most recent solid 5x5
    ]
    const result = recommendNext(fiveByFive, history, round5lb)
    // Completed 5x5 @ 195 → next is 200, NOT anything near 285.
    expect(Math.round(result.prescription!.weightKg / lbToKg(1))).toBe(200)
    expect(Math.round(result.basedOnWeightKg! / lbToKg(1))).toBe(195)
  })

  it('never exceeds the goal weight', () => {
    const history = [session(30, 220, 5, 5), session(10, 225, 5, 5)]
    const result = recommendNext(fiveByFive, history, round5lb)
    // Hit 5x5 @ 225 → achieved, capped at goal (never 230).
    expect(result.achievedGoal).toBe(true)
    expect(Math.round(result.prescription!.weightKg / lbToKg(1))).toBe(225)
  })

  it('repeats the weight when the full scheme was not completed', () => {
    // Only 3 of 5 sets reached 5 reps at 200 last time → hold at 200.
    const mixed: RecSession = {
      workoutId: 'w',
      startTime: NOW - 5 * DAY,
      sets: [
        { setType: 'working', weightKg: lbToKg(200), reps: 5 },
        { setType: 'working', weightKg: lbToKg(200), reps: 5 },
        { setType: 'working', weightKg: lbToKg(200), reps: 5 },
        { setType: 'working', weightKg: lbToKg(200), reps: 4 },
        { setType: 'working', weightKg: lbToKg(200), reps: 3 },
      ],
    }
    const result = recommendNext(fiveByFive, [session(30, 190, 5, 5), mixed], round5lb)
    expect(Math.round(result.prescription!.weightKg / lbToKg(1))).toBe(200)
    expect(result.achievedGoal).toBe(false)
  })

  it('ignores heavy singles and warmups when finding the working weight', () => {
    const withSingleAndWarmup: RecSession = {
      workoutId: 'w',
      startTime: NOW - 5 * DAY,
      sets: [
        { setType: 'warmup', weightKg: lbToKg(275), reps: 1 }, // absurd warmup, ignored
        { setType: 'working', weightKg: lbToKg(245), reps: 1 }, // heavy single, not a working scheme
        { setType: 'working', weightKg: lbToKg(185), reps: 5 },
        { setType: 'working', weightKg: lbToKg(185), reps: 5 },
        { setType: 'working', weightKg: lbToKg(185), reps: 5 },
        { setType: 'working', weightKg: lbToKg(185), reps: 5 },
        { setType: 'working', weightKg: lbToKg(185), reps: 5 },
      ],
    }
    const result = recommendNext(fiveByFive, [withSingleAndWarmup], round5lb)
    // Working weight is 185 (5x5), so next is 190 — not 245 or 275.
    expect(Math.round(result.basedOnWeightKg! / lbToKg(1))).toBe(185)
    expect(Math.round(result.prescription!.weightKg / lbToKg(1))).toBe(190)
  })

  it('returns no prescription when there is no recent working data', () => {
    const result = recommendNext(fiveByFive, [session(10, 135, 1, 1)], round5lb)
    expect(result.prescription).toBeNull()
    expect(result.explanation[0]).toContain('calibrate')
  })
})
