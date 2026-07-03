import { ipcMain } from 'electron'
import { listApiMethods, type AppApi, type Workout } from '@fitness/core'
import type { AppDatabase } from '@fitness/db'
import { createImportsApi } from './imports.js'
import { createAnalyticsApi } from './analytics.js'
import { createRecommendationsApi } from './recommendations.js'
import { createGarminApi } from './garmin-sync.js'
import type { GarminSession } from './garmin-auth.js'

/** Builds the desktop implementation of the AppApi contract. */
export function createAppApi(db: AppDatabase, garminAuth: GarminSession): AppApi {
  return {
    system: {
      ping: async () => 'pong',
    },
    exercises: {
      list: () => db.exercises.list(),
      create: (input) => db.exercises.create(input),
      update: (id, patch) => db.exercises.update(id, patch),
      records: (exerciseId) => db.records.listForExercise(exerciseId),
    },
    workouts: {
      list: (opts) => db.workouts.listSummaries(opts),
      get: (id) => db.workouts.get(id),
      save: async (workout: Workout) => {
        // Records must reflect exercises removed by the edit too.
        const touchedBefore = await db.workouts.exerciseIdsIn(workout.id)
        await db.workouts.save(workout)
        const touched = new Set([...touchedBefore, ...workout.exercises.map((e) => e.exerciseId)])
        await db.recomputeRecords([...touched])
        return (await db.workouts.get(workout.id))!
      },
      delete: async (id: string) => {
        const touched = await db.workouts.exerciseIdsIn(id)
        await db.workouts.delete(id)
        await db.recomputeRecords(touched)
      },
      lastPerformance: (exerciseId, beforeStartTime) =>
        db.workouts.lastPerformance(exerciseId, beforeStartTime),
    },
    settings: {
      get: () => db.settings.getSettings(),
      update: (patch) => db.settings.updateSettings(patch),
      listBars: () => db.settings.listBars(),
      saveBars: (bars) => db.settings.saveBars(bars),
      listPlates: () => db.settings.listPlates(),
      savePlates: (plates) => db.settings.savePlates(plates),
    },
    imports: createImportsApi(db),
    ...createAnalyticsApi(db),
    ...createRecommendationsApi(db),
    ...createGarminApi(db, garminAuth),
  }
}

/** Exposes every AppApi method as an ipcMain handle channel (`api:ns.method`). */
export function registerAppApi(api: AppApi): void {
  for (const [method, handler] of listApiMethods(api)) {
    ipcMain.handle(`api:${method}`, (_event, args: unknown[]) => handler(...args))
  }
}
