import { describe, expect, it } from 'vitest'
import type { Goal } from '../src/domain/types.js'
import { computeGoalProgress } from '../src/analytics/goal-progress.js'

const DAY = 86_400_000
const NOW = 100 * DAY

function goal(partial?: Partial<Goal>): Goal {
  return {
    id: 'g1',
    exerciseId: 'ex',
    metric: 'e1rm',
    targetValue: 120,
    atWeightKg: null,
    repsPerSet: null,
    targetDate: NOW + 60 * DAY,
    startValue: 100,
    startDate: NOW - 30 * DAY,
    isActive: true,
    achievedAt: null,
    createdAt: NOW - 30 * DAY,
    ...partial,
  }
}

/** value rises 0.5/day from 100 starting 30 days ago → 115 at NOW. */
function risingSeries(): Array<{ t: number; value: number }> {
  return Array.from({ length: 7 }, (_, i) => ({
    t: NOW - (30 - i * 5) * DAY,
    value: 100 + i * 2.5,
  }))
}

describe('computeGoalProgress', () => {
  it('computes fraction from start to target', () => {
    const progress = computeGoalProgress(goal(), risingSeries(), NOW)
    expect(progress.currentValue).toBe(115)
    expect(progress.fraction).toBeCloseTo(0.75, 6)
    expect(progress.achieved).toBe(false)
  })

  it('projects the trend to the target date and classifies pace', () => {
    // 0.5/day for 60 more days → ~145 at target vs target 120 → ahead.
    const ahead = computeGoalProgress(goal(), risingSeries(), NOW)
    expect(ahead.projectedValueAtTarget).toBeGreaterThan(140)
    expect(ahead.pace).toBe('ahead')
    expect(ahead.projection).not.toBeNull()

    // Target 150 needs ~70 more days but only 60 remain → behind.
    const behind = computeGoalProgress(goal({ targetValue: 150 }), risingSeries(), NOW)
    expect(behind.pace).toBe('behind')
    // Projected achieve date ≈ 70 days out.
    const days = (behind.projectedAchieveDate! - NOW) / DAY
    expect(days).toBeGreaterThan(55)
    expect(days).toBeLessThan(85)
  })

  it('marks achieved goals', () => {
    const progress = computeGoalProgress(goal({ targetValue: 110 }), risingSeries(), NOW)
    expect(progress.achieved).toBe(true)
    expect(progress.fraction).toBe(1)
    expect(progress.pace).toBe('ahead')
  })

  it('tracks a rep-scheme goal as sets-of-target completed', () => {
    // 5x5 goal: value per session = qualifying sets; target = 5 sets, start 0.
    const repScheme = goal({
      metric: 'rep_scheme',
      targetValue: 5,
      repsPerSet: 5,
      atWeightKg: 100,
      startValue: 0,
      targetDate: null,
    })
    // Sessions where the athlete completed 3, then 4 qualifying sets.
    const partial = computeGoalProgress(
      repScheme,
      [
        { t: NOW - 10 * DAY, value: 3 },
        { t: NOW - 3 * DAY, value: 4 },
      ],
      NOW,
    )
    expect(partial.currentValue).toBe(4)
    expect(partial.fraction).toBeCloseTo(0.8, 6)
    expect(partial.achieved).toBe(false)

    // A session with all 5 sets completes the goal.
    const done = computeGoalProgress(repScheme, [{ t: NOW - DAY, value: 5 }], NOW)
    expect(done.achieved).toBe(true)
    expect(done.fraction).toBe(1)
  })

  it('handles empty or flat series without exploding', () => {
    const empty = computeGoalProgress(goal(), [], NOW)
    expect(empty.currentValue).toBeNull()
    expect(empty.pace).toBe('no-data')

    const flat = computeGoalProgress(
      goal(),
      [
        { t: NOW - 20 * DAY, value: 100 },
        { t: NOW - 10 * DAY, value: 100 },
        { t: NOW, value: 100 },
      ],
      NOW,
    )
    expect(flat.pace).toBe('behind') // flat trend won't reach 120
    expect(flat.projectedAchieveDate).toBeNull()
  })
})
