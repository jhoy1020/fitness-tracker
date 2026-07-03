import { Decoder, Profile, Stream } from '@garmin/fitsdk'
import type { ImportedExercise, ImportedSet, ImportedWorkout } from '@fitness/core'

/** FIT timestamps count seconds since 1989-12-31T00:00:00Z. */
export const FIT_EPOCH_MS = 631_065_600_000

interface FitSetMesg {
  timestamp?: Date | string
  startTime?: Date | string
  duration?: number
  repetitions?: number
  weight?: number
  setType?: string
  category?: Array<string | number>
  categorySubtype?: Array<string | number>
  messageIndex?: number
}

interface FitSessionMesg {
  startTime?: Date | string
  timestamp?: Date | string
  sport?: string | number
  subSport?: string | number
}

interface FitActivityMesg {
  timestamp?: Date | string
  localTimestamp?: Date | string | number
}

function toEpochMs(value: Date | string | undefined): number | null {
  if (value === undefined) return null
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

/** camelCase profile enum → Garmin's UPPER_SNAKE convention. */
export function toUpperSnake(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([a-zA-Z])(\d)/g, '$1_$2')
    .toUpperCase()
}

type ProfileTypes = Record<string, Record<string, string>>

function resolveCategory(raw: Array<string | number> | undefined): string | null {
  const first = raw?.[0]
  if (first === undefined || first === null) return null
  if (typeof first === 'string') return toUpperSnake(first)
  const types = (Profile as { types?: ProfileTypes }).types
  const name = types?.['exerciseCategory']?.[String(first)]
  return name ? toUpperSnake(name) : null
}

/**
 * The decoder leaves category_subtype as a raw number because its enum
 * depends on the category (e.g. benchPressExerciseName). Resolve it manually.
 */
function resolveExerciseName(
  categoryCamel: string | null,
  raw: Array<string | number> | undefined,
): string | null {
  const first = raw?.[0]
  if (first === undefined || first === null) return null
  if (typeof first === 'string') return toUpperSnake(first)
  if (!categoryCamel) return null
  const types = (Profile as { types?: ProfileTypes }).types
  const enumName = `${categoryCamel}ExerciseName`
  const name = types?.[enumName]?.[String(first)]
  return name ? toUpperSnake(name) : null
}

function rawCategoryCamel(raw: Array<string | number> | undefined): string | null {
  const first = raw?.[0]
  if (typeof first === 'string') return first
  if (typeof first === 'number') {
    const types = (Profile as { types?: ProfileTypes }).types
    return types?.['exerciseCategory']?.[String(first)] ?? null
  }
  return null
}

export interface ParsedFit {
  workout: ImportedWorkout | null
  /** True when the file decoded but contains no strength sets. */
  notStrength: boolean
}

/**
 * Decodes a FIT activity file into the shared import model. Active sets are
 * grouped into exercises by contiguous runs of the same Garmin category+name;
 * rest sets are dropped (their duration is implicit between set start times).
 */
export function parseFitBuffer(bytes: Uint8Array, sourceFile: string, fileHash: string): ParsedFit {
  const stream = Stream.fromByteArray(bytes)
  const decoder = new Decoder(stream)
  if (!decoder.isFIT()) return { workout: null, notStrength: true }

  const { messages } = decoder.read() as {
    messages: {
      setMesgs?: FitSetMesg[]
      sessionMesgs?: FitSessionMesg[]
      activityMesgs?: FitActivityMesg[]
    }
  }

  const sets = (messages.setMesgs ?? []).filter((set) => set.setType === 'active')
  if (sets.length === 0) return { workout: null, notStrength: true }

  const session = messages.sessionMesgs?.[0]
  const activity = messages.activityMesgs?.[0]

  // Timezone: activity.localTimestamp is left as raw FIT-epoch local seconds.
  let tzOffsetMin: number | null = null
  const activityUtc = toEpochMs(activity?.timestamp)
  if (activity && activityUtc !== null) {
    const local = activity.localTimestamp
    const localMs =
      typeof local === 'number' ? local * 1000 + FIT_EPOCH_MS : toEpochMs(local ?? undefined)
    if (localMs !== null) {
      tzOffsetMin = Math.round((localMs - activityUtc) / 60_000)
    }
  }

  const importedSets: Array<ImportedSet & { key: string; category: string | null; name: string | null }> =
    sets.map((set, index) => {
      const categoryCamel = rawCategoryCamel(set.category)
      const category = resolveCategory(set.category)
      const name = resolveExerciseName(categoryCamel, set.categorySubtype)
      return {
        reps: set.repetitions ?? null,
        weightKg: typeof set.weight === 'number' && set.weight > 0 ? set.weight : null,
        durationSec: set.duration ?? null,
        startTime: toEpochMs(set.startTime),
        messageIndex: set.messageIndex ?? index,
        key: `${category ?? '?'}|${name ?? '?'}`,
        category,
        name,
      }
    })

  // Group contiguous same-exercise runs.
  const exercises: ImportedExercise[] = []
  for (const set of importedSets) {
    const last = exercises.at(-1) as
      | (ImportedExercise & { key?: string })
      | undefined
    const lastKey = last ? `${last.garminCategory ?? '?'}|${last.garminName ?? '?'}` : null
    if (last && lastKey === set.key) {
      last.sets.push({
        reps: set.reps,
        weightKg: set.weightKg,
        durationSec: set.durationSec,
        startTime: set.startTime,
        messageIndex: set.messageIndex,
      })
    } else {
      exercises.push({
        garminCategory: set.category,
        garminName: set.name,
        sets: [
          {
            reps: set.reps,
            weightKg: set.weightKg,
            durationSec: set.durationSec,
            startTime: set.startTime,
            messageIndex: set.messageIndex,
          },
        ],
      })
    }
  }

  const firstSetStart = importedSets
    .map((s) => s.startTime)
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b)[0]
  const startTime = toEpochMs(session?.startTime) ?? firstSetStart ?? null
  if (startTime === null) return { workout: null, notStrength: true }

  return {
    notStrength: false,
    workout: {
      garminActivityId: null,
      startTime,
      endTime: toEpochMs(session?.timestamp),
      tzOffsetMin,
      name: null,
      sourceFile,
      fileHash,
      exercises,
    },
  }
}
