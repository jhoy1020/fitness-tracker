import type { DoubleProgressionConfig, ProgressionConfigRepository } from '@fitness/core'
import type { Db } from '../sqlite.js'

/**
 * Per-exercise progression config overrides. State is never stored — the
 * engine replays full history, so edits can't corrupt it.
 */
export class SqliteProgressionConfigRepository implements ProgressionConfigRepository {
  constructor(private readonly db: Db) {}

  async get(exerciseId: string): Promise<DoubleProgressionConfig | null> {
    const row = this.db
      .prepare("SELECT config_json FROM progression_state WHERE exercise_id = ? AND scheme = 'double-progression'")
      .get(exerciseId) as { config_json: string } | undefined
    return row ? (JSON.parse(row.config_json) as DoubleProgressionConfig) : null
  }

  async set(exerciseId: string, config: DoubleProgressionConfig): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO progression_state (exercise_id, scheme, config_json, state_json, updated_at)
         VALUES (?, 'double-progression', ?, '{}', ?)
         ON CONFLICT(exercise_id) DO UPDATE SET
           scheme = 'double-progression', config_json = excluded.config_json, updated_at = excluded.updated_at`,
      )
      .run(exerciseId, JSON.stringify(config), Date.now())
  }
}
