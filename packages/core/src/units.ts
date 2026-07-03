import type { WeightUnit } from './domain/types.js'

/** Exact international avoirdupois pound. */
export const KG_PER_LB = 0.45359237

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB
}

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB
}

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : lbToKg(value)
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kgToLb(kg)
}

/**
 * Format a stored kg weight in the user's display unit, trimmed to at most
 * `decimals` places (default 1) with no trailing zeros. "102.1", not "102.10".
 */
export function formatWeight(kg: number, unit: WeightUnit, decimals = 1): string {
  const value = fromKg(kg, unit)
  const rounded = Number(value.toFixed(decimals))
  return String(rounded)
}
