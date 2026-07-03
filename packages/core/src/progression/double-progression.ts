import type { SetType } from '../domain/types.js'

/**
 * Double progression: work in a rep range at a fixed weight; when every
 * target set reaches the top of the range, add weight and start again at the
 * bottom. Two consecutive sessions below the bottom of the range trigger a
 * deload. Deterministic and explainable — every output says why.
 */

export interface DoubleProgressionConfig {
  targetSets: number
  repsMin: number
  repsMax: number
  /** Weight jump after topping the range; callers pass a plate-rounded step. */
  incrementKg: number
  /** Fraction removed on deload (0.1 = 10%). */
  deloadFraction: number
  failuresBeforeDeload: number
}

export const DEFAULT_DOUBLE_PROGRESSION: DoubleProgressionConfig = {
  targetSets: 3,
  repsMin: 8,
  repsMax: 12,
  incrementKg: 2.5,
  deloadFraction: 0.1,
  failuresBeforeDeload: 2,
}

export interface ProgressionSetResult {
  setType: SetType
  weightKg: number | null
  reps: number | null
}

export interface ProgressionSession {
  workoutId: string
  startTime: number
  sets: ProgressionSetResult[]
}

export interface DoubleProgressionState {
  /** Working weight to prescribe next. Null until a session establishes it. */
  currentWeightKg: number | null
  consecutiveFailures: number
}

export const INITIAL_STATE: DoubleProgressionState = {
  currentWeightKg: null,
  consecutiveFailures: 0,
}

export interface Prescription {
  sets: number
  repsMin: number
  repsMax: number
  weightKg: number
}

export type ProgressionEventType = 'increase' | 'hold' | 'deload' | 'start'

export interface ProgressionStep {
  state: DoubleProgressionState
  event: ProgressionEventType | null
  explanation: string[]
}

/** Rounds prescriptions to physically loadable weights (injected by the caller). */
export type WeightRounder = (kg: number) => number

const identityRounder: WeightRounder = (kg) => kg

/**
 * Applies one completed session to the progression state.
 * Pure: (config, state, session) → new state + explanation.
 */
export function applySession(
  config: DoubleProgressionConfig,
  state: DoubleProgressionState,
  session: ProgressionSession,
  round: WeightRounder = identityRounder,
): ProgressionStep {
  const working = session.sets.filter(
    (set) => set.setType !== 'warmup' && set.weightKg !== null && set.weightKg > 0 && set.reps !== null,
  )
  if (working.length === 0) {
    return { state, event: null, explanation: ['No weighted working sets in this session.'] }
  }

  const topWeight = Math.max(...working.map((set) => set.weightKg!))
  // Sets performed at (or near) the session's top weight are the ones judged.
  const judged = working.filter((set) => set.weightKg! >= topWeight * 0.975)

  if (state.currentWeightKg === null) {
    return {
      state: { currentWeightKg: topWeight, consecutiveFailures: 0 },
      event: 'start',
      explanation: [`Baseline set from this session's top weight.`],
    }
  }

  // The user may deviate from the prescription; judge what actually happened
  // and track the heavier of plan vs. reality.
  const current = Math.max(state.currentWeightKg, topWeight)

  const setsAtTop = judged.filter((set) => set.reps! >= config.repsMax).length
  const anyBelowMin = judged.some((set) => set.reps! < config.repsMin)

  if (setsAtTop >= config.targetSets) {
    const increased = round(current + config.incrementKg)
    const next = increased > current ? increased : current + config.incrementKg
    return {
      state: { currentWeightKg: next, consecutiveFailures: 0 },
      event: 'increase',
      explanation: [
        `Hit ${setsAtTop}×${config.repsMax}+ — top of the rep range. Move up.`,
      ],
    }
  }

  if (anyBelowMin) {
    const failures = state.consecutiveFailures + 1
    if (failures >= config.failuresBeforeDeload) {
      const deloaded = round(current * (1 - config.deloadFraction))
      return {
        state: { currentWeightKg: deloaded, consecutiveFailures: 0 },
        event: 'deload',
        explanation: [
          `Below ${config.repsMin} reps in ${failures} straight sessions — deload ${Math.round(config.deloadFraction * 100)}% and rebuild.`,
        ],
      }
    }
    return {
      state: { currentWeightKg: current, consecutiveFailures: failures },
      event: 'hold',
      explanation: [
        `Fell below ${config.repsMin} reps. Hold the weight; one more miss triggers a deload.`,
      ],
    }
  }

  return {
    state: { currentWeightKg: current, consecutiveFailures: 0 },
    event: 'hold',
    explanation: [`In the range but not at ${config.repsMax} on all sets yet — add reps at this weight.`],
  }
}

export interface ProgressionResult {
  prescription: Prescription | null
  state: DoubleProgressionState
  lastEvent: ProgressionEventType | null
  explanation: string[]
}

/**
 * Replays the full session history from scratch (edits and deletes can never
 * corrupt state) and produces the next prescription.
 */
export function runDoubleProgression(
  config: DoubleProgressionConfig,
  sessions: ProgressionSession[],
  round: WeightRounder = identityRounder,
): ProgressionResult {
  const ordered = [...sessions].sort((a, b) => a.startTime - b.startTime)
  let state = INITIAL_STATE
  let lastStep: ProgressionStep | null = null
  for (const session of ordered) {
    const step = applySession(config, state, session, round)
    state = step.state
    if (step.event !== null) lastStep = step
  }

  if (state.currentWeightKg === null) {
    return {
      prescription: null,
      state,
      lastEvent: null,
      explanation: ['Log a session with weighted sets to establish a baseline.'],
    }
  }

  return {
    prescription: {
      sets: config.targetSets,
      repsMin: config.repsMin,
      repsMax: config.repsMax,
      weightKg: round(state.currentWeightKg),
    },
    state,
    lastEvent: lastStep?.event ?? null,
    explanation: lastStep?.explanation ?? [],
  }
}
