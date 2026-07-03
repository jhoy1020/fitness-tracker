import { describe, expect, it } from 'vitest'
import { formatWeight, fromKg, kgToLb, lbToKg, toKg } from '../src/units.js'

describe('unit conversion', () => {
  it('converts lb to kg exactly', () => {
    expect(lbToKg(45)).toBeCloseTo(20.41165665, 6)
    expect(lbToKg(225)).toBeCloseTo(102.058, 3)
  })

  it('round-trips without drift', () => {
    for (const lb of [2.5, 5, 45, 135, 225, 405]) {
      expect(kgToLb(lbToKg(lb))).toBeCloseTo(lb, 9)
    }
  })

  it('toKg/fromKg are identity for kg', () => {
    expect(toKg(100, 'kg')).toBe(100)
    expect(fromKg(100, 'kg')).toBe(100)
  })

  it('formats display weights without trailing zeros', () => {
    expect(formatWeight(lbToKg(225), 'lb')).toBe('225')
    expect(formatWeight(102.058, 'lb')).toBe('225')
    expect(formatWeight(100, 'kg')).toBe('100')
    expect(formatWeight(102.5, 'kg')).toBe('102.5')
  })
})
