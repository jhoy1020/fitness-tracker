import type { SetType } from '../domain/types.js'

/**
 * Recommends the next session from RECENT proven performance rather than by
 * replaying an idealized progression over all history (which compounds every
 * past success into an unrealistic number). It finds the heaviest weight you
 * actually completed the set scheme at in the recent window, then steps up one
 * increment when you've hit the top of the rep range — capped at any goal
 * weight. This keeps suggestions tied to what you can currently do.
 */

export interface RecSet {
  setType: SetType
  weightKg: number | null
  reps: number | null
}

export interface RecSession {
  workoutId: string
  /** epoch ms */
  startTime: number
  sets: RecSet[]
}

export interface RecommendConfig {
  targetSets: number
  repsMin: number
  repsMax: number
  incrementKg: number
  /** Cap suggestions at this load (e.g. a 5x5 @ 225 goal). */
  goalWeightKg?: number | null
}

export interface NextPrescription {
  sets: number
  repsMin: number
  repsMax: number
  weightKg: number
}

export interface RecommendResult {
  prescription: NextPrescription | null
  /** The recent proven working weight the suggestion is based on. */
  basedOnWeightKg: number | null
  achievedGoal: boolean
  explanation: string[]
}

export type WeightRounder = (kg: number) => number
const identity: WeightRounder = (kg) => kg

/** Recent history to consider; older sessions don't reflect current strength. */
export const RECENT_WINDOW_MS = 56 * 24 * 60 * 60 * 1000
/** If nothing falls in the window, use at least this many latest sessions. */
const MIN_RECENT_SESSIONS = 6
/** Group set weights to 0.25 kg so tiny float differences still match. */
function weightKey(kg: number): number {
  return Math.round(kg * 4) / 4
}

interface SchemeAtWeight {
  weightKg: number
  /** Working sets at this weight that met the minimum reps. */
  qualifyingSets: number
  /** Whether enough of those sets also reached the top of the range. */
  fullScheme: boolean
}

/**
 * The heaviest weight in a session that was actually *worked* — at least a few
 * sets in the rep range — so a heavy single or a light warm-up isn't mistaken
 * for the working weight.
 */
function schemeWeight(session: RecSession, config: RecommendConfig): SchemeAtWeight | null {
  const minSetsToCount = Math.min(3, config.targetSets)
  const byWeight = new Map<number, number[]>()
  for (const set of session.sets) {
    if (set.setType === 'warmup' || set.weightKg === null || set.weightKg <= 0 || set.reps === null) {
      continue
    }
    const key = weightKey(set.weightKg)
    const list = byWeight.get(key) ?? []
    list.push(set.reps)
    byWeight.set(key, list)
  }

  let best: SchemeAtWeight | null = null
  for (const [weightKg, repsList] of byWeight) {
    const qualifying = repsList.filter((r) => r >= config.repsMin)
    if (qualifying.length < minSetsToCount) continue
    const atTop = qualifying.filter((r) => r >= config.repsMax).length
    const scheme: SchemeAtWeight = {
      weightKg,
      qualifyingSets: qualifying.length,
      fullScheme: atTop >= config.targetSets,
    }
    if (!best || scheme.weightKg > best.weightKg) best = scheme
  }
  return best
}

export function recommendNext(
  config: RecommendConfig,
  sessions: RecSession[],
  round: WeightRounder = identity,
): RecommendResult {
  if (sessions.length === 0) {
    return {
      prescription: null,
      basedOnWeightKg: null,
      achievedGoal: false,
      explanation: ['Log a few working sets and a suggestion will appear.'],
    }
  }

  const ordered = [...sessions].sort((a, b) => a.startTime - b.startTime)
  const latest = ordered[ordered.length - 1]!.startTime
  let recent = ordered.filter((s) => s.startTime >= latest - RECENT_WINDOW_MS)
  if (recent.length < MIN_RECENT_SESSIONS) {
    recent = ordered.slice(-MIN_RECENT_SESSIONS)
  }

  // Proven working weight = heaviest scheme weight completed recently.
  let working: SchemeAtWeight | null = null
  let workingSessionTime = 0
  for (const session of recent) {
    const scheme = schemeWeight(session, config)
    if (!scheme) continue
    if (!working || scheme.weightKg > working.weightKg) {
      working = scheme
      workingSessionTime = session.startTime
    }
  }

  if (!working) {
    return {
      prescription: null,
      basedOnWeightKg: null,
      achievedGoal: false,
      explanation: [
        `No recent sessions with ${Math.min(3, config.targetSets)}+ working sets of ${config.repsMin}+ reps — do a few straight sets and this will calibrate.`,
      ],
    }
  }

  // Did the most recent session at (roughly) the working weight hit the full
  // scheme? If so, it's time to add weight; otherwise repeat it.
  const atWorking = recent
    .filter((s) => {
      const scheme = schemeWeight(s, config)
      return scheme !== null && Math.abs(scheme.weightKg - working!.weightKg) < 0.25
    })
    .sort((a, b) => b.startTime - a.startTime)
  const lastAtWorking = atWorking[0]
  const hitFullScheme = lastAtWorking ? schemeWeight(lastAtWorking, config)!.fullScheme : false

  const goal = config.goalWeightKg ?? null
  const repRange =
    config.repsMin === config.repsMax
      ? `${config.repsMin}`
      : `${config.repsMin}–${config.repsMax}`
  const explanation: string[] = []

  // Already at/above the goal weight with the full scheme → done.
  if (goal !== null && working.weightKg >= goal - 0.25 && working.fullScheme) {
    return {
      prescription: { sets: config.targetSets, repsMin: config.repsMin, repsMax: config.repsMax, weightKg: round(goal) },
      basedOnWeightKg: working.weightKg,
      achievedGoal: true,
      explanation: [`You've hit ${config.targetSets}×${repRange} at your goal weight. Nice work.`],
    }
  }

  let nextKg: number
  if (hitFullScheme) {
    nextKg = round(working.weightKg + config.incrementKg)
    if (nextKg <= working.weightKg) nextKg = working.weightKg + config.incrementKg
    explanation.push(
      `Last time you completed ${config.targetSets}×${config.repsMax} at this weight — add a little and keep going.`,
    )
  } else {
    nextKg = round(working.weightKg)
    const daysAgo = Math.round((latest - workingSessionTime) / 86_400_000)
    explanation.push(
      `Based on your recent working weight${daysAgo > 3 ? ` (${daysAgo} days ago)` : ''}: aim to complete all ${config.targetSets} sets at ${config.repsMax} reps before moving up.`,
    )
  }

  if (goal !== null && nextKg > goal) {
    nextKg = round(goal)
    explanation.push(`Capped at your goal weight.`)
  }

  return {
    prescription: { sets: config.targetSets, repsMin: config.repsMin, repsMax: config.repsMax, weightKg: nextKg },
    basedOnWeightKg: working.weightKg,
    achievedGoal: false,
    explanation,
  }
}
