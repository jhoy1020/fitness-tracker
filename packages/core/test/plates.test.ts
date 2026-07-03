import { describe, expect, it } from 'vitest'
import type { Bar, Plate } from '../src/domain/types.js'
import { closestLoad, nextLoadableKgAbove, roundToLoadableKg } from '../src/plates.js'
import { lbToKg } from '../src/units.js'

const lbBar: Bar = { id: 'bar', name: 'Olympic bar', weight: 45, unit: 'lb', isDefault: true }
const lbPlates: Plate[] = [
  { id: 'p45', weight: 45, unit: 'lb', pairCount: 4 },
  { id: 'p25', weight: 25, unit: 'lb', pairCount: 2 },
  { id: 'p10', weight: 10, unit: 'lb', pairCount: 4 },
  { id: 'p5', weight: 5, unit: 'lb', pairCount: 2 },
  { id: 'p2_5', weight: 2.5, unit: 'lb', pairCount: 2 },
]

describe('closestLoad', () => {
  it('loads an exact target (225 lb = bar + 2x45 per side)', () => {
    const load = closestLoad(lbToKg(225), lbBar, lbPlates)
    expect(load.totalKg).toBeCloseTo(lbToKg(225), 6)
    expect(load.perSide).toEqual([{ weight: 45, unit: 'lb', count: 2 }])
  })

  it('combines plate sizes (185 lb = 45 + 25 per side)', () => {
    const load = closestLoad(lbToKg(185), lbBar, lbPlates)
    expect(load.totalKg).toBeCloseTo(lbToKg(185), 6)
    expect(load.perSide).toEqual([
      { weight: 45, unit: 'lb', count: 1 },
      { weight: 25, unit: 'lb', count: 1 },
    ])
  })

  it('rounds an unloadable target to the nearest loadable weight', () => {
    // 227 lb: nearest loadable is 225 (diff 2) vs 230 (diff 3)
    const load = closestLoad(lbToKg(227), lbBar, lbPlates)
    expect(load.totalKg).toBeCloseTo(lbToKg(225), 6)
  })

  it('prefers rounding down on ties', () => {
    // 227.5 lb is equidistant between 225 and 230 → prefer 225
    const load = closestLoad(lbToKg(227.5), lbBar, lbPlates)
    expect(load.totalKg).toBeCloseTo(lbToKg(225), 6)
  })

  it('respects pair counts', () => {
    // Only 4 pairs of 45s: max is bar + 8x45 + smaller plates
    const load = closestLoad(lbToKg(1000), lbBar, lbPlates)
    const maxLb = 45 + 2 * (4 * 45 + 2 * 25 + 4 * 10 + 2 * 5 + 2 * 2.5)
    expect(load.totalKg).toBeCloseTo(lbToKg(maxLb), 6)
  })

  it('returns bare bar when target is below bar weight', () => {
    const load = closestLoad(lbToKg(20), lbBar, lbPlates)
    expect(load.totalKg).toBeCloseTo(lbToKg(45), 6)
    expect(load.perSide).toEqual([])
  })
})

describe('roundToLoadableKg / nextLoadableKgAbove', () => {
  it('rounding is stable for already-loadable weights', () => {
    expect(roundToLoadableKg(lbToKg(135), lbBar, lbPlates)).toBeCloseTo(lbToKg(135), 6)
  })

  it('finds the next loadable step up (smallest plates are 2.5 lb pairs → +5 lb)', () => {
    const next = nextLoadableKgAbove(lbToKg(135), lbBar, lbPlates)
    expect(next).not.toBeNull()
    expect(next!).toBeCloseTo(lbToKg(140), 6)
  })
})
