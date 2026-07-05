import {
  toWorkoutAggregate,
  UNMAPPED_EXERCISE_ID,
  type AppApi,
  type SyncResult,
} from '@fitness/core'
import { GarminApiError, GarminConnectClient } from '@fitness/garmin'
import type { AppDatabase } from '@fitness/db'
import { GarminAuthError, type GarminSession } from './garmin-auth.js'

const PAGE_SIZE = 50
/** Re-scan slightly past the last synced activity to catch backdated uploads. */
const OVERLAP_MS = 7 * 86_400_000
const LAST_SYNC_AT = 'garmin.lastSyncAt'
const LAST_ACTIVITY_START = 'garmin.lastActivityStartMs'

export function createGarminApi(db: AppDatabase, auth: GarminSession): Pick<AppApi, 'garmin'> {
  return {
    garmin: {
      status: async () => {
        const lastSync = db.syncStateGet(LAST_SYNC_AT)
        return {
          connected: await auth.isConnected(),
          lastSyncAt: lastSync ? Number(lastSync) : null,
        }
      },

      connect: async () => ({ connected: await auth.connectInteractive() }),

      disconnect: () => auth.disconnect(),

      sync: async (): Promise<SyncResult> => {
        const result: SyncResult = { imported: 0, skipped: 0, unresolvedExercises: 0, errors: [] }
        // API calls run INSIDE the authenticated Garmin page (auth.apiRequest);
        // the client's URL is stripped to a gc-api path and the raw result is
        // wrapped back into a Response so the client's parsing works unchanged.
        const client = new GarminConnectClient({
          fetchFn: (async (input: string | URL | Request) => {
            const path = String(input).replace('https://connect.garmin.com/gc-api', '')
            const res = await auth.apiRequest(path)
            return new Response(res.body, {
              status: res.status || 502,
              headers: { 'content-type': res.contentType || 'text/plain' },
            })
          }) as typeof fetch,
          userAgent: auth.userAgent(),
        })
        const previousNewest = Number(db.syncStateGet(LAST_ACTIVITY_START) ?? 0)
        const cutoff = previousNewest > 0 ? previousNewest - OVERLAP_MS : 0
        const touched = new Set<string>()
        let newestSeen = previousNewest

        try {
          let start = 0
          pages: for (;;) {
            const page = await client.listActivities(start, PAGE_SIZE)
            if (page.length === 0) break
            for (const activity of page) {
              // List is newest-first; stop once we're past already-synced history.
              if (activity.startTimeMs < cutoff) break pages
              if (!activity.isStrength) continue
              newestSeen = Math.max(newestSeen, activity.startTimeMs)

              // App wins: anything already in the DB (possibly user-edited) is
              // never overwritten by a re-sync.
              const existing = await db.workouts.findByGarminActivityId(activity.activityId)
              if (existing) {
                result.skipped++
                continue
              }

              try {
                const imported = await client.fetchWorkout(activity)
                const workout = await toWorkoutAggregate(imported, 'garmin-sync', (alias) =>
                  db.exercises.resolveAlias(alias),
                )
                await db.workouts.save(workout)
                result.imported++
                for (const exercise of workout.exercises) {
                  touched.add(exercise.exerciseId)
                  if (exercise.exerciseId === UNMAPPED_EXERCISE_ID) result.unresolvedExercises++
                }
              } catch (error) {
                result.errors.push(
                  `Activity ${activity.activityId}: ${error instanceof Error ? error.message : String(error)}`,
                )
                if (result.errors.length >= 5) break pages
              }
            }
            start += PAGE_SIZE
          }
        } catch (error) {
          if (error instanceof GarminAuthError) {
            result.errors.push('Garmin session expired — click Connect to sign in again.')
          } else if (error instanceof GarminApiError) {
            result.errors.push(
              `Garmin API error (${error.status}) — Garmin may have changed something or be rate limiting; try again later.`,
            )
          } else {
            result.errors.push(error instanceof Error ? error.message : String(error))
          }
        }

        if (touched.size > 0) await db.recomputeRecords([...touched])
        if (newestSeen > previousNewest) db.syncStateSet(LAST_ACTIVITY_START, String(newestSeen))
        db.syncStateSet(LAST_SYNC_AT, String(Date.now()))
        return result
      },
    },
  }
}
