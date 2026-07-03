import { newId, type ExerciseRecord, type RecordsRepository } from '@fitness/core'
import { transaction, type Db } from '../sqlite.js'

interface RecordRow {
  exercise_id: string
  record_type: string
  rep_count: number | null
  value: number
  weight_kg: number | null
  set_id: string | null
  workout_id: string
  achieved_at: number
}

export class SqliteRecordsRepository implements RecordsRepository {
  constructor(private readonly db: Db) {}

  async replaceForExercise(exerciseId: string, records: ExerciseRecord[]): Promise<void> {
    const insert = this.db.prepare(
      `INSERT INTO records_cache (id, exercise_id, record_type, rep_count, value, weight_kg, set_id, workout_id, achieved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM records_cache WHERE exercise_id = ?').run(exerciseId)
      for (const record of records) {
        insert.run(
          newId(),
          record.exerciseId,
          record.recordType,
          record.repCount,
          record.value,
          record.weightKg,
          record.setId,
          record.workoutId,
          record.achievedAt,
        )
      }
    })
  }

  async listForExercise(exerciseId: string): Promise<ExerciseRecord[]> {
    const rows = this.db
      .prepare(
        'SELECT exercise_id, record_type, rep_count, value, weight_kg, set_id, workout_id, achieved_at FROM records_cache WHERE exercise_id = ?',
      )
      .all(exerciseId) as unknown as RecordRow[]
    return rows.map((row) => ({
      exerciseId: row.exercise_id,
      recordType: row.record_type as ExerciseRecord['recordType'],
      repCount: row.rep_count,
      value: row.value,
      weightKg: row.weight_kg,
      setId: row.set_id,
      workoutId: row.workout_id,
      achievedAt: row.achieved_at,
    }))
  }
}
