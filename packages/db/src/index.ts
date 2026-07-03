import {
  computeExerciseRecords,
  type ExerciseRepository,
  type GoalRepository,
  type ImportMetaRepository,
  type ProgressionConfigRepository,
  type RecordsRepository,
  type SettingsRepository,
  type WorkoutRepository,
} from '@fitness/core'
import { openSqlite, type Db } from './sqlite.js'
import { runMigrations } from './migrations.js'
import { ensureUnmappedExercise, seedIfEmpty } from './seed/index.js'
import { SqliteExerciseRepository } from './repositories/exercise-repo.js'
import { SqliteWorkoutRepository } from './repositories/workout-repo.js'
import { SqliteRecordsRepository } from './repositories/records-repo.js'
import { SqliteSettingsRepository } from './repositories/settings-repo.js'
import { SqliteImportMetaRepository } from './repositories/import-repo.js'
import { SqliteGoalRepository } from './repositories/goal-repo.js'
import { SqliteProgressionConfigRepository } from './repositories/progression-repo.js'

export interface AppDatabase {
  sqlite: Db
  exercises: ExerciseRepository
  workouts: WorkoutRepository
  records: RecordsRepository
  settings: SettingsRepository
  importMeta: ImportMetaRepository
  goals: GoalRepository
  progressionConfig: ProgressionConfigRepository
  /** Recomputes the records cache for the given exercises from full history. */
  recomputeRecords(exerciseIds: string[]): Promise<void>
  syncStateGet(key: string): string | null
  syncStateSet(key: string, value: string): void
  close(): void
}

/** Opens (creating if needed) the app database, running migrations and seeds. */
export function openDatabase(filePath: string): AppDatabase {
  const sqlite = openSqlite(filePath)
  runMigrations(sqlite)
  seedIfEmpty(sqlite)
  ensureUnmappedExercise(sqlite)

  const workouts = new SqliteWorkoutRepository(sqlite)
  const records = new SqliteRecordsRepository(sqlite)

  return {
    sqlite,
    exercises: new SqliteExerciseRepository(sqlite),
    workouts,
    records,
    settings: new SqliteSettingsRepository(sqlite),
    importMeta: new SqliteImportMetaRepository(sqlite),
    goals: new SqliteGoalRepository(sqlite),
    progressionConfig: new SqliteProgressionConfigRepository(sqlite),
    async recomputeRecords(exerciseIds: string[]): Promise<void> {
      for (const exerciseId of exerciseIds) {
        const entries = await workouts.recordEntries(exerciseId)
        await records.replaceForExercise(exerciseId, computeExerciseRecords(exerciseId, entries))
      }
    },
    syncStateGet: (key) => {
      const row = sqlite.prepare('SELECT value FROM sync_state WHERE key = ?').get(key) as
        | { value: string }
        | undefined
      return row?.value ?? null
    },
    syncStateSet: (key, value) => {
      sqlite
        .prepare(
          'INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run(key, value)
    },
    close: () => sqlite.close(),
  }
}
