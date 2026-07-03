/**
 * Estimated one-rep max.
 *
 * Hybrid formula: Brzycki is more accurate at low reps, Epley at moderate
 * reps. The crossover is frozen as a constant — changing it silently rewrites
 * every historical e1RM and PR, so treat it as part of the data format.
 */

/** Reps at or below this use Brzycki; above use Epley. Frozen — see module doc. */
export const E1RM_CROSSOVER_REPS = 5

/** Above this rep count, e1RM formulas are unreliable; we return null. */
export const E1RM_MAX_REPS = 12

export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0 || !Number.isFinite(weightKg) || !Number.isInteger(reps)) {
    return null
  }
  if (reps > E1RM_MAX_REPS) return null
  if (reps === 1) return weightKg
  if (reps <= E1RM_CROSSOVER_REPS) {
    // Brzycki: w * 36 / (37 - r)
    return (weightKg * 36) / (37 - reps)
  }
  // Epley: w * (1 + r / 30)
  return weightKg * (1 + reps / 30)
}
