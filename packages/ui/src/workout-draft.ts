import { newId, type Workout, type WorkoutExercise, type WorkoutSet } from '@fitness/core'

export function createEmptyWorkout(): Workout {
  const now = Date.now()
  return {
    id: newId(),
    startTime: now,
    endTime: null,
    tzOffsetMin: -new Date().getTimezoneOffset(),
    name: null,
    notes: null,
    source: 'manual',
    garminActivityId: null,
    exercises: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function createSet(previous?: WorkoutSet): WorkoutSet {
  return {
    id: newId(),
    setType: 'working',
    weightKg: previous?.weightKg ?? null,
    reps: previous?.reps ?? null,
    targetWeightKg: null,
    targetReps: null,
    rpe: null,
    isCompleted: true,
    durationSec: null,
    startTime: null,
    source: 'manual',
    garminMessageIndex: null,
  }
}

export function createWorkoutExercise(exerciseId: string, orderIndex: number): WorkoutExercise {
  return {
    id: newId(),
    exerciseId,
    orderIndex,
    supersetGroupId: null,
    rawGarminCategory: null,
    rawGarminName: null,
    notes: null,
    sets: [createSet()],
  }
}

/** Epoch ms → value usable by <input type="datetime-local"> (local time). */
export function toDatetimeLocal(epochMs: number): string {
  const d = new Date(epochMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDatetimeLocal(value: string): number {
  return new Date(value).getTime()
}
