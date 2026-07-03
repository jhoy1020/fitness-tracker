import type { ImportedWorkout } from '@fitness/core'
import { groupContiguousExercises, type RawActiveSet } from './grouping.js'

/**
 * Garmin Connect web-API client. Deliberately Electron-free: the access
 * token comes from an injected provider (the desktop shell does browser-based
 * login and token exchange; a future web port could do the same server-side).
 */

const API_BASE = 'https://connectapi.garmin.com'

export interface GarminTokenProvider {
  /** Returns a valid OAuth bearer for connectapi.garmin.com. */
  getAccessToken(): Promise<string>
}

export interface GarminActivitySummary {
  activityId: number
  activityName: string | null
  /** Epoch ms UTC. */
  startTimeMs: number
  tzOffsetMin: number | null
  isStrength: boolean
}

interface RawActivity {
  activityId: number
  activityName?: string | null
  startTimeGMT?: string
  startTimeLocal?: string
  activityType?: { typeKey?: string }
}

interface RawExerciseSet {
  exercises?: Array<{ category?: string | null; name?: string | null; probability?: number }>
  duration?: number | null
  repetitionCount?: number | null
  /** Grams (Garmin's internal APIs use grams for weight). */
  weight?: number | null
  setType?: string
  startTime?: string | null
  messageIndex?: number | null
  wktStepIndex?: number | null
}

/** 'YYYY-MM-DD HH:mm:ss' (no zone) → epoch ms interpreted as UTC. */
function parseGarminTimestamp(value: string | undefined): number | null {
  if (!value) return null
  const ms = Date.parse(`${value.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? ms : null
}

export class GarminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'GarminApiError'
  }
}

export interface GarminClientOptions {
  /** Delay between successive API calls; be polite, this is unofficial. */
  requestDelayMs?: number
  fetchFn?: typeof fetch
}

export class GarminConnectClient {
  private readonly delayMs: number
  private readonly fetchFn: typeof fetch
  private lastRequestAt = 0

  constructor(
    private readonly tokens: GarminTokenProvider,
    options?: GarminClientOptions,
  ) {
    this.delayMs = options?.requestDelayMs ?? 400
    this.fetchFn = options?.fetchFn ?? fetch
  }

  private async request<T>(path: string): Promise<T> {
    // Sequential pacing + one retry on 429.
    const sinceLast = Date.now() - this.lastRequestAt
    if (sinceLast < this.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs - sinceLast))
    }
    for (let attempt = 0; ; attempt++) {
      this.lastRequestAt = Date.now()
      const token = await this.tokens.getAccessToken()
      const response = await this.fetchFn(`${API_BASE}${path}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'User-Agent': 'GCM-iOS-5.7.2.1',
        },
      })
      if (response.status === 429 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 30_000))
        continue
      }
      if (!response.ok) {
        throw new GarminApiError(`Garmin API ${response.status} for ${path}`, response.status)
      }
      return (await response.json()) as T
    }
  }

  /** One page of the activity list, newest first. */
  async listActivities(start: number, limit: number): Promise<GarminActivitySummary[]> {
    const raw = await this.request<RawActivity[]>(
      `/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`,
    )
    return raw
      .map((activity) => {
        const startTimeMs = parseGarminTimestamp(activity.startTimeGMT)
        const localMs = parseGarminTimestamp(activity.startTimeLocal)
        if (startTimeMs === null) return null
        return {
          activityId: activity.activityId,
          activityName: activity.activityName ?? null,
          startTimeMs,
          tzOffsetMin: localMs !== null ? Math.round((localMs - startTimeMs) / 60_000) : null,
          isStrength: activity.activityType?.typeKey === 'strength_training',
        }
      })
      .filter((a): a is GarminActivitySummary => a !== null)
  }

  /** Fetches set-level detail and normalizes into the shared import model. */
  async fetchWorkout(activity: GarminActivitySummary): Promise<ImportedWorkout> {
    const detail = await this.request<{ exerciseSets?: RawExerciseSet[] }>(
      `/activity-service/activity/${activity.activityId}/exerciseSets`,
    )
    const tz = activity.tzOffsetMin ?? 0

    const active: RawActiveSet[] = (detail.exerciseSets ?? [])
      .filter((set) => (set.setType ?? '').toUpperCase() === 'ACTIVE')
      .map((set, index) => {
        // Highest-probability classification wins; raw key kept for re-mapping.
        const best = (set.exercises ?? [])
          .slice()
          .sort((a, b) => (b.probability ?? 0) - (a.probability ?? 0))[0]
        const localStart = parseGarminTimestamp(set.startTime ?? undefined)
        return {
          category: best?.category ?? null,
          name: best?.name ?? null,
          reps: set.repetitionCount ?? null,
          weightKg: set.weight != null && set.weight > 0 ? set.weight / 1000 : null,
          durationSec: set.duration ?? null,
          // exerciseSets startTime is local wall-clock; shift to UTC.
          startTime: localStart !== null ? localStart - tz * 60_000 : null,
          messageIndex: set.messageIndex ?? index,
        }
      })

    return {
      garminActivityId: activity.activityId,
      startTime: activity.startTimeMs,
      endTime: null,
      tzOffsetMin: activity.tzOffsetMin,
      name: activity.activityName,
      sourceFile: `garmin-sync:${activity.activityId}`,
      fileHash: `garmin-activity:${activity.activityId}`,
      exercises: groupContiguousExercises(active),
    }
  }
}
