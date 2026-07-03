import { countsForRecords, type RecordSetEntry } from './records.js'
import { estimateOneRepMax } from './e1rm.js'

export type PrType = 'weight' | 'e1rm' | 'session_volume' | 'reps_at_weight'

export interface PrEvent {
  type: PrType
  workoutId: string
  /** Session date, epoch ms. */
  achievedAt: number
  /** New best value (kg for weight/e1rm/volume; reps for reps_at_weight). */
  value: number
  /** Weight the rep PR happened at (reps_at_weight only). */
  weightKg: number | null
  previousValue: number | null
}

/**
 * Replays an exercise's history chronologically and emits PR events: heaviest
 * weight, best e1RM, best session volume, and rep PRs (more reps than any
 * earlier set at the same or higher weight — heavier-set weight PRs don't
 * double-count as rep PRs). At most one event per type per session.
 */
export function detectPrEvents(entries: RecordSetEntry[]): PrEvent[] {
  const scorable = entries
    .filter((e) => countsForRecords(e.setType) && e.weightKg !== null && e.weightKg > 0)
    .sort((a, b) => a.achievedAt - b.achievedAt)

  // Group into sessions preserving chronology.
  const sessions = new Map<string, RecordSetEntry[]>()
  for (const entry of scorable) {
    const list = sessions.get(entry.workoutId) ?? []
    list.push(entry)
    sessions.set(entry.workoutId, list)
  }

  const events: PrEvent[] = []
  let bestWeight: number | null = null
  let bestE1rm: number | null = null
  let bestVolume: number | null = null
  // History of (weightKg, reps) maxima for rep-PR detection.
  const repHistory: Array<{ weightKg: number; reps: number }> = []

  for (const [workoutId, sets] of sessions) {
    const achievedAt = sets[0]!.achievedAt
    // PRs compare against history BEFORE this session; otherwise the first
    // session would emit PRs against its own earlier sets.
    const startBestWeight = bestWeight
    const startBestE1rm = bestE1rm
    let sessionVolume = 0
    let weightEvent: PrEvent | null = null
    let e1rmEvent: PrEvent | null = null
    let repEvent: PrEvent | null = null
    const sessionRepCandidates: Array<{ weightKg: number; reps: number }> = []

    for (const set of sets) {
      const weight = set.weightKg!
      sessionVolume += set.reps !== null ? weight * set.reps : 0

      if (bestWeight === null || weight > bestWeight) {
        weightEvent = {
          type: 'weight',
          workoutId,
          achievedAt,
          value: weight,
          weightKg: weight,
          previousValue: startBestWeight,
        }
        bestWeight = weight
      } else if (set.reps !== null) {
        // Rep PR: beat the best rep count ever done at >= this weight.
        const previousBest = repHistory
          .filter((h) => h.weightKg >= weight - 1e-9)
          .reduce<number | null>((max, h) => (max === null || h.reps > max ? h.reps : max), null)
        if (previousBest !== null && set.reps > previousBest) {
          if (!repEvent || set.reps > repEvent.value) {
            repEvent = {
              type: 'reps_at_weight',
              workoutId,
              achievedAt,
              value: set.reps,
              weightKg: weight,
              previousValue: previousBest,
            }
          }
        }
      }

      if (set.reps !== null) {
        const e1rm = estimateOneRepMax(weight, set.reps)
        if (e1rm !== null && (bestE1rm === null || e1rm > bestE1rm)) {
          e1rmEvent = {
            type: 'e1rm',
            workoutId,
            achievedAt,
            value: e1rm,
            weightKg: weight,
            previousValue: startBestE1rm,
          }
          bestE1rm = e1rm
        }
        sessionRepCandidates.push({ weightKg: weight, reps: set.reps })
      }
    }

    if (sessionVolume > 0 && (bestVolume === null || sessionVolume > bestVolume)) {
      // First session sets the baseline silently; only later improvements are PRs.
      if (bestVolume !== null) {
        events.push({
          type: 'session_volume',
          workoutId,
          achievedAt,
          value: sessionVolume,
          weightKg: null,
          previousValue: bestVolume,
        })
      }
      bestVolume = sessionVolume
    }
    if (weightEvent && weightEvent.previousValue !== null) events.push(weightEvent)
    if (e1rmEvent && e1rmEvent.previousValue !== null) events.push(e1rmEvent)
    if (repEvent) events.push(repEvent)

    repHistory.push(...sessionRepCandidates)
  }

  return events.sort((a, b) => a.achievedAt - b.achievedAt)
}
