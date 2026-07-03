import type { ImportedExercise, ImportedSet } from '@fitness/core'

export interface RawActiveSet extends ImportedSet {
  /** UPPER_SNAKE Garmin category, or null. */
  category: string | null
  /** UPPER_SNAKE Garmin exercise name, or null. */
  name: string | null
}

/** Groups an ordered list of active sets into contiguous same-exercise runs. */
export function groupContiguousExercises(sets: RawActiveSet[]): ImportedExercise[] {
  const exercises: ImportedExercise[] = []
  let lastKey: string | null = null
  for (const set of sets) {
    const key = `${set.category ?? '?'}|${set.name ?? '?'}`
    const importedSet: ImportedSet = {
      reps: set.reps,
      weightKg: set.weightKg,
      durationSec: set.durationSec,
      startTime: set.startTime,
      messageIndex: set.messageIndex,
    }
    if (lastKey === key && exercises.length > 0) {
      exercises.at(-1)!.sets.push(importedSet)
    } else {
      exercises.push({ garminCategory: set.category, garminName: set.name, sets: [importedSet] })
      lastKey = key
    }
  }
  return exercises
}
