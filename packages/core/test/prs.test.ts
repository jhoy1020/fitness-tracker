import { describe, expect, it } from 'vitest'
import type { RecordSetEntry } from '../src/analytics/records.js'
import { detectPrEvents } from '../src/analytics/prs.js'

let setCounter = 0
function set(
  workoutId: string,
  achievedAt: number,
  weightKg: number,
  reps: number,
  setType: RecordSetEntry['setType'] = 'working',
): RecordSetEntry {
  return { setId: `s${setCounter++}`, workoutId, achievedAt, setType, weightKg, reps }
}

describe('detectPrEvents', () => {
  it('emits no PRs for the first session (baseline)', () => {
    expect(detectPrEvents([set('w1', 1, 100, 5), set('w1', 1, 90, 8)])).toEqual([])
  })

  it('detects weight, e1rm, volume, and rep PRs across sessions', () => {
    const events = detectPrEvents([
      // Session 1: baseline. 100x5 (e1RM 112.5), volume 500.
      set('w1', 1, 100, 5),
      // Session 2: 105x5 → weight PR + e1RM PR; volume 525 → volume PR.
      set('w2', 2, 105, 5),
      // Session 3: 100x7 → rep PR at 100 (was 5); e1RM Epley 100*(1+7/30)=123.3 > 118.1 → e1RM PR; volume 700 → volume PR.
      set('w3', 3, 100, 7),
    ])

    const types = (workoutId: string) =>
      events.filter((e) => e.workoutId === workoutId).map((e) => e.type).sort()

    expect(types('w2')).toEqual(['e1rm', 'session_volume', 'weight'])
    expect(types('w3')).toEqual(['e1rm', 'reps_at_weight', 'session_volume'])

    const repPr = events.find((e) => e.type === 'reps_at_weight')!
    expect(repPr.value).toBe(7)
    expect(repPr.previousValue).toBe(5)
    expect(repPr.weightKg).toBe(100)
  })

  it('does not double-count a weight PR as a rep PR', () => {
    const events = detectPrEvents([set('w1', 1, 100, 5), set('w2', 2, 110, 5)])
    expect(events.filter((e) => e.type === 'reps_at_weight')).toHaveLength(0)
    expect(events.filter((e) => e.type === 'weight')).toHaveLength(1)
  })

  it('ignores warmup sets entirely', () => {
    const events = detectPrEvents([
      set('w1', 1, 100, 5),
      set('w2', 2, 200, 5, 'warmup'), // absurd warmup should not create PRs
    ])
    expect(events).toHaveLength(0)
  })
})
