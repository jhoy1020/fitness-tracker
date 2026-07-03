import type {
  AppSettings,
  Bar,
  Exercise,
  ExerciseRecord,
  LastPerformance,
  Plate,
  Workout,
  WorkoutSummary,
} from './domain/types.js'
import type { ExercisePatch, NewExercise, NewGoal } from './domain/repositories.js'
import type {
  ImportPreviewItem,
  ImportResult,
  MissingWeightWorkout,
  SyncResult,
  UnresolvedGroup,
} from './import/import-model.js'
import type { CalendarDay, SessionPoint, WeeklyVolumePoint } from './analytics/time-series.js'
import type { PrEvent } from './analytics/prs.js'
import type { GoalProgress } from './analytics/goal-progress.js'
import type {
  DoubleProgressionConfig,
  Prescription,
  ProgressionEventType,
} from './progression/double-progression.js'
import type { PlateauCheck } from './progression/plateau.js'

export interface PrEventWithExercise extends PrEvent {
  exerciseId: string
  exerciseName: string
}

export interface GoalWithProgress extends GoalProgress {
  exerciseName: string
}

export interface Recommendation {
  exerciseId: string
  exerciseName: string
  prescription: Prescription | null
  lastEvent: ProgressionEventType | null
  explanation: string[]
  plateau: PlateauCheck
  lastTrainedAt: number | null
}

/**
 * The single API surface between the UI and the backend.
 *
 * On desktop this is implemented in the Electron main process and transported
 * over IPC; a future web port implements the same interface over HTTP. The UI
 * only ever sees this contract, which is what keeps it platform-agnostic.
 * Everything crossing this boundary must be JSON-serializable.
 */
export interface AppApi {
  system: {
    ping(): Promise<string>
  }
  exercises: {
    list(): Promise<Exercise[]>
    create(input: NewExercise): Promise<Exercise>
    update(id: string, patch: ExercisePatch): Promise<Exercise>
    records(exerciseId: string): Promise<ExerciseRecord[]>
  }
  workouts: {
    list(opts?: { limit?: number; offset?: number }): Promise<WorkoutSummary[]>
    get(id: string): Promise<Workout | null>
    save(workout: Workout): Promise<Workout>
    delete(id: string): Promise<void>
    lastPerformance(exerciseId: string, beforeStartTime: number): Promise<LastPerformance | null>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
    listBars(): Promise<Bar[]>
    saveBars(bars: Bar[]): Promise<void>
    listPlates(): Promise<Plate[]>
    savePlates(plates: Plate[]): Promise<void>
  }
  analytics: {
    /** Per-session chart points (top-set weight, best e1RM, volume) for one exercise. */
    exerciseSeries(exerciseId: string): Promise<SessionPoint[]>
    prEvents(exerciseId: string): Promise<PrEvent[]>
    recentPrs(limit: number): Promise<PrEventWithExercise[]>
    /** Weekly volume; scope to one exercise or pass null for everything. */
    weeklyVolume(exerciseId: string | null): Promise<WeeklyVolumePoint[]>
    weeklyMuscleVolume(): Promise<Array<{ weekStart: string; muscle: string; volumeKg: number }>>
    calendar(): Promise<CalendarDay[]>
  }
  goals: {
    list(): Promise<GoalWithProgress[]>
    create(input: NewGoal): Promise<void>
    setActive(id: string, isActive: boolean): Promise<void>
    delete(id: string): Promise<void>
  }
  recommendations: {
    /** Recommendations for recently trained exercises, most-due first. */
    nextWorkout(): Promise<Recommendation[]>
    forExercise(exerciseId: string): Promise<Recommendation | null>
    getConfig(exerciseId: string): Promise<DoubleProgressionConfig>
    setConfig(exerciseId: string, config: DoubleProgressionConfig): Promise<void>
  }
  imports: {
    /** Opens a native file picker for .fit / Garmin export .zip files. */
    pickFiles(): Promise<string[]>
    preview(paths: string[]): Promise<{ items: ImportPreviewItem[]; errors: Array<{ file: string; message: string }> }>
    commit(paths: string[], includePossibleDuplicates: boolean): Promise<ImportResult>
    unresolvedGroups(): Promise<UnresolvedGroup[]>
    assignMapping(input: {
      category: string | null
      name: string | null
      exerciseId: string
      remapPast: boolean
    }): Promise<{ remapped: number }>
    missingWeights(): Promise<MissingWeightWorkout[]>
  }
  garmin: {
    status(): Promise<{ connected: boolean; lastSyncAt: number | null }>
    /** Opens the Garmin login window when there's no valid session. */
    connect(): Promise<{ connected: boolean }>
    disconnect(): Promise<void>
    /** Incremental sync of strength activities. */
    sync(): Promise<SyncResult>
  }
}

/** Transports move a "namespace.method" call and its args across a boundary. */
export type ApiTransport = (method: string, args: unknown[]) => Promise<unknown>

/**
 * Builds a fully-typed AppApi client from any transport (IPC today, HTTP
 * later). Method calls become `transport('namespace.method', args)`.
 */
export function createApiClient(transport: ApiTransport): AppApi {
  const cache = new Map<string, object>()
  return new Proxy({} as AppApi & Record<string, unknown>, {
    get(_target, namespace: string) {
      let ns = cache.get(namespace)
      if (!ns) {
        ns = new Proxy(
          {},
          {
            get(_nsTarget, method: string) {
              return (...args: unknown[]) => transport(`${namespace}.${method}`, args)
            },
          },
        )
        cache.set(namespace, ns)
      }
      return ns
    },
  })
}

/**
 * Flattens an AppApi implementation into ["namespace.method", handler] pairs
 * so a server (IPC or HTTP) can register every endpoint generically.
 */
export function listApiMethods(
  api: AppApi,
): Array<[method: string, handler: (...args: unknown[]) => Promise<unknown>]> {
  const entries: Array<[string, (...args: unknown[]) => Promise<unknown>]> = []
  for (const [namespace, methods] of Object.entries(api)) {
    for (const [name, fn] of Object.entries(methods as Record<string, unknown>)) {
      if (typeof fn === 'function') {
        entries.push([
          `${namespace}.${name}`,
          fn as (...args: unknown[]) => Promise<unknown>,
        ])
      }
    }
  }
  return entries
}
