import type { ImportedWorkout } from '@fitness/core'
import { groupContiguousExercises, type RawActiveSet } from './grouping.js'

/**
 * Garmin Connect web-API client. Deliberately Electron-free: the access
 * token comes from an injected provider (the desktop shell does browser-based
 * login and token exchange; a future web port could do the same server-side).
 */

/**
 * The Garmin Connect web app's same-origin API proxy. Calls here are
 * authenticated by session cookies (no bearer token), so the injected
 * fetchFn must carry the Garmin cookies (the desktop shell passes an Electron
 * partition-bound fetch).
 */
const GC_API_BASE = 'https://connect.garmin.com/gc-api'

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
  /**
   * Session-bound fetch that carries the Garmin cookies — the gc-api proxy
   * authenticates by cookie, so a plain fetch without them is rejected. The
   * desktop shell passes the Electron partition's fetch.
   */
  fetchFn: typeof fetch
  /** Must match the browser session the cookies belong to. */
  userAgent?: string
  /** Override the API base (defaults to connect.garmin.com/gc-api). */
  baseUrl?: string
}

export class GarminConnectClient {
  private readonly delayMs: number
  private readonly fetchFn: typeof fetch
  private readonly userAgent: string | null
  private readonly baseUrl: string
  private lastRequestAt = 0

  constructor(options: GarminClientOptions) {
    this.delayMs = options.requestDelayMs ?? 400
    this.fetchFn = options.fetchFn
    this.userAgent = options.userAgent ?? null
    this.baseUrl = options.baseUrl ?? GC_API_BASE
  }

  private async request<T>(path: string): Promise<T> {
    // Sequential pacing + one retry on 429.
    const sinceLast = Date.now() - this.lastRequestAt
    if (sinceLast < this.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs - sinceLast))
    }
    for (let attempt = 0; ; attempt++) {
      this.lastRequestAt = Date.now()
      const headers: Record<string, string> = {
        Accept: 'application/json, text/plain, */*',
        NK: 'NT',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: 'https://connect.garmin.com/modern/',
        Origin: 'https://connect.garmin.com',
      }
      if (this.userAgent) headers['User-Agent'] = this.userAgent
      const response = await this.fetchFn(`${this.baseUrl}${path}`, {
        headers,
        credentials: 'include',
      })
      if (response.status === 429 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 30_000))
        continue
      }
      if (!response.ok) {
        throw new GarminApiError(`Garmin API ${response.status} for ${path}`, response.status)
      }
      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.includes('json')) {
        // An unauthenticated call redirects to the SSO login HTML page.
        throw new GarminApiError(`Garmin API returned non-JSON for ${path} (session expired?)`, 401)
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
