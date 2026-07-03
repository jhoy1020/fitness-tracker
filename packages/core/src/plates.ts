import type { Bar, Plate } from './domain/types.js'
import { toKg } from './units.js'

export interface PlateLoad {
  /** Total achievable weight (bar + both sides), kg. */
  totalKg: number
  /** Plates for ONE side, heaviest first, in their native unit. */
  perSide: Array<{ weight: number; unit: 'kg' | 'lb'; count: number }>
}

interface PlateOption {
  weight: number
  unit: 'kg' | 'lb'
  kg: number
  pairCount: number
}

/**
 * Finds the loadable weight closest to `targetKg` for a bar and plate
 * inventory (plates load in pairs). Exact subset-sum over the inventory —
 * inventories are small, so exhaustive search is fine. Ties prefer the
 * lighter load (round down rather than overshoot).
 */
export function closestLoad(targetKg: number, bar: Bar, plates: Plate[]): PlateLoad {
  const barKg = toKg(bar.weight, bar.unit)
  const options: PlateOption[] = plates
    .filter((p) => p.pairCount > 0 && p.weight > 0)
    .map((p) => ({ weight: p.weight, unit: p.unit, kg: toKg(p.weight, p.unit), pairCount: p.pairCount }))
    .sort((a, b) => b.kg - a.kg)

  const perSideTarget = Math.max(0, (targetKg - barKg) / 2)

  // Equivalent loads (e.g. 2x45 vs 45+25+2x10 lb) differ by float noise, so
  // comparisons use a 1e-6 kg tolerance. Ties prefer the lighter load, then
  // the fewest plates.
  const EPS = 1e-6
  let best: { perSideKg: number; plateCount: number; counts: number[] } = {
    perSideKg: 0,
    plateCount: 0,
    counts: options.map(() => 0),
  }
  let bestDiff = perSideTarget

  const counts = options.map(() => 0)
  const search = (index: number, sumKg: number, plateCount: number): void => {
    const diff = Math.abs(perSideTarget - sumKg)
    const isBetter =
      diff < bestDiff - EPS ||
      (Math.abs(diff - bestDiff) <= EPS &&
        (sumKg < best.perSideKg - EPS ||
          (Math.abs(sumKg - best.perSideKg) <= EPS && plateCount < best.plateCount)))
    if (isBetter) {
      bestDiff = diff
      best = { perSideKg: sumKg, plateCount, counts: [...counts] }
    }
    if (index >= options.length || sumKg > perSideTarget + bestDiff + EPS) return
    const option = options[index]!
    for (let n = option.pairCount; n >= 0; n--) {
      counts[index] = n
      search(index + 1, sumKg + n * option.kg, plateCount + n)
    }
    counts[index] = 0
  }
  search(0, 0, 0)

  return {
    totalKg: barKg + 2 * best.perSideKg,
    perSide: options
      .map((option, i) => ({ weight: option.weight, unit: option.unit, count: best.counts[i] ?? 0 }))
      .filter((p) => p.count > 0),
  }
}

/**
 * Rounds a target weight to the nearest loadable weight. Used by the
 * progression engine so prescriptions are always physically loadable.
 */
export function roundToLoadableKg(targetKg: number, bar: Bar, plates: Plate[]): number {
  return closestLoad(targetKg, bar, plates).totalKg
}

/**
 * The smallest possible weight increase from the given load (the "plate
 * step"), used to pick sensible progression increments. Returns null when no
 * heavier load exists.
 */
export function nextLoadableKgAbove(currentKg: number, bar: Bar, plates: Plate[]): number | null {
  // Walk up in small steps until the rounded value exceeds current.
  const epsilon = 1e-6
  for (let bump = 0.25; bump <= 50; bump += 0.25) {
    const candidate = closestLoad(currentKg + bump, bar, plates).totalKg
    if (candidate > currentKg + epsilon) return candidate
  }
  return null
}
