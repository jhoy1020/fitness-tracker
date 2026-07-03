import { dialog } from 'electron'
import {
  buildImportPreview,
  garminAliasKeys,
  toWorkoutAggregate,
  UNMAPPED_EXERCISE_ID,
  type AppApi,
  type ImportDeps,
  type ImportResult,
} from '@fitness/core'
import { parseImportFiles } from '@fitness/garmin'
import type { AppDatabase } from '@fitness/db'

export function createImportsApi(db: AppDatabase): AppApi['imports'] {
  const deps: ImportDeps = {
    resolveAlias: (alias) => db.exercises.resolveAlias(alias),
    findWorkoutByGarminActivityId: (id) => db.workouts.findByGarminActivityId(id),
    isFileImported: (hash) => db.importMeta.isFileImported(hash),
    findWorkoutsNear: (startTime, windowMs) => db.workouts.findNearStartTime(startTime, windowMs),
  }

  return {
    pickFiles: async () => {
      const result = await dialog.showOpenDialog({
        title: 'Import Garmin workouts',
        filters: [
          { name: 'Garmin files', extensions: ['fit', 'zip'] },
          { name: 'All files', extensions: ['*'] },
        ],
        properties: ['openFile', 'multiSelections'],
      })
      return result.canceled ? [] : result.filePaths
    },

    preview: async (paths: string[]) => {
      const parsed = await parseImportFiles(paths)
      const items = await buildImportPreview(parsed.workouts, deps)
      return { items, errors: parsed.errors }
    },

    commit: async (paths: string[], includePossibleDuplicates: boolean) => {
      const parsed = await parseImportFiles(paths)
      const preview = await buildImportPreview(parsed.workouts, deps)

      const result: ImportResult = { imported: 0, skippedDuplicates: 0, unresolvedExercises: 0 }
      const touchedExercises = new Set<string>()
      const workoutIdsByFile = new Map<string, string[]>()

      for (let i = 0; i < parsed.workouts.length; i++) {
        const imported = parsed.workouts[i]!
        const item = preview[i]!
        const shouldImport =
          item.status === 'new' ||
          (item.status === 'possible-duplicate' && includePossibleDuplicates)
        if (!shouldImport) {
          result.skippedDuplicates++
          continue
        }

        const source = imported.sourceFile.includes('!') ? 'garmin-export' : 'fit-file'
        const workout = await toWorkoutAggregate(imported, source, deps.resolveAlias)
        await db.workouts.save(workout)
        result.imported++
        for (const exercise of workout.exercises) {
          touchedExercises.add(exercise.exerciseId)
          if (exercise.exerciseId === UNMAPPED_EXERCISE_ID) result.unresolvedExercises++
        }
        const list = workoutIdsByFile.get(imported.fileHash) ?? []
        list.push(workout.id)
        workoutIdsByFile.set(imported.fileHash, list)
      }

      for (const [hash, workoutIds] of workoutIdsByFile) {
        const filename =
          parsed.workouts.find((w) => w.fileHash === hash)?.sourceFile.split('!')[0] ?? 'unknown'
        await db.importMeta.recordFile(hash, filename, workoutIds)
      }
      await db.recomputeRecords([...touchedExercises])
      return result
    },

    unresolvedGroups: () => db.importMeta.unresolvedGroups(),

    assignMapping: async ({ category, name, exerciseId, remapPast }) => {
      // Remember the mapping for future imports (user aliases always win).
      const keys = garminAliasKeys({ garminCategory: category, garminName: name, sets: [] })
      const exact = keys[0]
      if (exact && name) {
        await db.exercises.addAlias({ exerciseId, alias: exact, source: 'user' })
      } else if (category && category !== 'UNKNOWN') {
        await db.exercises.addAlias({ exerciseId, alias: `garmin:${category}/*`, source: 'user' })
      }

      let remapped = 0
      if (remapPast) {
        const outcome = await db.importMeta.remapPast(category, name, exerciseId)
        remapped = outcome.count
        await db.recomputeRecords([exerciseId, ...outcome.previousExerciseIds])
      }
      return { remapped }
    },

    missingWeights: () => db.importMeta.missingWeightWorkouts(),
  }
}
