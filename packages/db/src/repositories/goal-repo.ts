import { newId, type Goal, type GoalRepository, type NewGoal } from '@fitness/core'
import type { Db } from '../sqlite.js'

interface GoalRow {
  id: string
  exercise_id: string
  metric: string
  target_value: number
  at_weight_kg: number | null
  reps_per_set: number | null
  target_date: number | null
  start_value: number | null
  start_date: number
  is_active: number
  achieved_at: number | null
  created_at: number
}

function toDomain(row: GoalRow): Goal {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    metric: row.metric as Goal['metric'],
    targetValue: row.target_value,
    atWeightKg: row.at_weight_kg,
    repsPerSet: row.reps_per_set,
    targetDate: row.target_date,
    startValue: row.start_value,
    startDate: row.start_date,
    isActive: row.is_active === 1,
    achievedAt: row.achieved_at,
    createdAt: row.created_at,
  }
}

export class SqliteGoalRepository implements GoalRepository {
  constructor(private readonly db: Db) {}

  async list(opts?: { activeOnly?: boolean }): Promise<Goal[]> {
    const sql = opts?.activeOnly
      ? 'SELECT * FROM goals WHERE is_active = 1 ORDER BY created_at DESC'
      : 'SELECT * FROM goals ORDER BY created_at DESC'
    return (this.db.prepare(sql).all() as unknown as GoalRow[]).map(toDomain)
  }

  async create(input: NewGoal & { startValue: number | null; startDate: number }): Promise<Goal> {
    const row: GoalRow = {
      id: newId(),
      exercise_id: input.exerciseId,
      metric: input.metric,
      target_value: input.targetValue,
      at_weight_kg: input.atWeightKg ?? null,
      reps_per_set: input.repsPerSet ?? null,
      target_date: input.targetDate ?? null,
      start_value: input.startValue,
      start_date: input.startDate,
      is_active: 1,
      achieved_at: null,
      created_at: Date.now(),
    }
    this.db
      .prepare(
        `INSERT INTO goals (id, exercise_id, metric, target_value, at_weight_kg, reps_per_set, target_date, start_value, start_date, is_active, achieved_at, created_at)
         VALUES (@id, @exercise_id, @metric, @target_value, @at_weight_kg, @reps_per_set, @target_date, @start_value, @start_date, @is_active, @achieved_at, @created_at)`,
      )
      .run({ ...row })
    return toDomain(row)
  }

  async update(
    id: string,
    patch: Partial<Pick<Goal, 'targetValue' | 'targetDate' | 'isActive' | 'achievedAt'>>,
  ): Promise<Goal> {
    const sets: string[] = []
    const values: Array<number | null> = []
    if (patch.targetValue !== undefined) {
      sets.push('target_value = ?')
      values.push(patch.targetValue)
    }
    if (patch.targetDate !== undefined) {
      sets.push('target_date = ?')
      values.push(patch.targetDate)
    }
    if (patch.isActive !== undefined) {
      sets.push('is_active = ?')
      values.push(patch.isActive ? 1 : 0)
    }
    if (patch.achievedAt !== undefined) {
      sets.push('achieved_at = ?')
      values.push(patch.achievedAt)
    }
    if (sets.length > 0) {
      this.db.prepare(`UPDATE goals SET ${sets.join(', ')} WHERE id = ?`).run(...values, id)
    }
    const row = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id) as GoalRow | undefined
    if (!row) throw new Error(`Goal not found: ${id}`)
    return toDomain(row)
  }

  async delete(id: string): Promise<void> {
    this.db.prepare('DELETE FROM goals WHERE id = ?').run(id)
  }
}
