import { describe, expect, it } from 'vitest'
import { estimateOneRepMax } from '../src/analytics/e1rm.js'

describe('estimateOneRepMax', () => {
  it('returns the weight itself for a single', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100)
  })

  it('uses Brzycki at or below the crossover (5 reps)', () => {
    // Brzycki: 100 * 36 / (37 - 5) = 112.5
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(112.5, 6)
    // 100 * 36 / (37 - 3) ≈ 105.882
    expect(estimateOneRepMax(100, 3)).toBeCloseTo(105.882, 3)
  })

  it('uses Epley above the crossover', () => {
    // Epley: 100 * (1 + 8/30) ≈ 126.667
    expect(estimateOneRepMax(100, 8)).toBeCloseTo(126.667, 3)
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.333, 3)
  })

  it('returns null outside the reliable range', () => {
    expect(estimateOneRepMax(100, 13)).toBeNull()
    expect(estimateOneRepMax(100, 0)).toBeNull()
    expect(estimateOneRepMax(0, 5)).toBeNull()
    expect(estimateOneRepMax(-10, 5)).toBeNull()
    expect(estimateOneRepMax(100, 2.5)).toBeNull()
  })
})
