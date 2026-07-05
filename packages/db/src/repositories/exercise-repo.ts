import {
  newId,
  type Exercise,
  type ExerciseAlias,
  type ExercisePatch,
  type ExerciseRepository,
  type NewExercise,
} from '@fitness/core'
import { transaction, type Db } from '../sqlite.js'

interface ExerciseRow {
  id: string
  name: string
  equipment: string
  primary_muscles: string
  secondary_muscles: string
  is_bodyweight: number
  is_custom: number
  forked_from_id: string | null
  notes: string | null
  created_at: number
  updated_at: number
}

function toDomain(row: ExerciseRow, keywords: string[] = []): Exercise {
  return {
    id: row.id,
    name: row.name,
    equipment: row.equipment as Exercise['equipment'],
    primaryMuscles: JSON.parse(row.primary_muscles) as Exercise['primaryMuscles'],
    secondaryMuscles: JSON.parse(row.secondary_muscles) as Exercise['secondaryMuscles'],
    keywords,
    isBodyweight: row.is_bodyweight === 1,
    isCustom: row.is_custom === 1,
    forkedFromId: row.forked_from_id,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class SqliteExerciseRepository implements ExerciseRepository {
  constructor(private readonly db: Db) {}

  /** Maps each exercise id to its text: search keywords (prefix stripped). */
  private keywordsByExercise(): Map<string, string[]> {
    const rows = this.db
      .prepare("SELECT exercise_id, alias FROM exercise_aliases WHERE alias LIKE 'text:%'")
      .all() as unknown as Array<{ exercise_id: string; alias: string }>
    const map = new Map<string, string[]>()
    for (const row of rows) {
      const list = map.get(row.exercise_id) ?? []
      list.push(row.alias.slice('text:'.length))
      map.set(row.exercise_id, list)
    }
    return map
  }

  async list(): Promise<Exercise[]> {
    const rows = this.db
      .prepare('SELECT * FROM exercises ORDER BY name')
      .all() as unknown as ExerciseRow[]
    const keywords = this.keywordsByExercise()
    return rows.map((row) => toDomain(row, keywords.get(row.id) ?? []))
  }

  async get(id: string): Promise<Exercise | null> {
    const row = this.db.prepare('SELECT * FROM exercises WHERE id = ?').get(id) as
      | ExerciseRow
      | undefined
    if (!row) return null
    const keywords = (
      this.db
        .prepare("SELECT alias FROM exercise_aliases WHERE exercise_id = ? AND alias LIKE 'text:%'")
        .all(id) as unknown as Array<{ alias: string }>
    ).map((r) => r.alias.slice('text:'.length))
    return toDomain(row, keywords)
  }

  async create(input: NewExercise, opts?: { isCustom?: boolean }): Promise<Exercise> {
    const now = Date.now()
    const row: ExerciseRow = {
      id: newId(),
      name: input.name,
      equipment: input.equipment,
      primary_muscles: JSON.stringify(input.primaryMuscles),
      secondary_muscles: JSON.stringify(input.secondaryMuscles),
      is_bodyweight: input.isBodyweight ? 1 : 0,
      is_custom: (opts?.isCustom ?? true) ? 1 : 0,
      forked_from_id: input.forkedFromId ?? null,
      notes: input.notes ?? null,
      created_at: now,
      updated_at: now,
    }
    this.db
      .prepare(
        `INSERT INTO exercises (id, name, equipment, primary_muscles, secondary_muscles, is_bodyweight, is_custom, forked_from_id, notes, created_at, updated_at)
         VALUES (@id, @name, @equipment, @primary_muscles, @secondary_muscles, @is_bodyweight, @is_custom, @forked_from_id, @notes, @created_at, @updated_at)`,
      )
      .run({ ...row })
    return toDomain(row)
  }

  async update(id: string, patch: ExercisePatch): Promise<Exercise> {
    const sets: string[] = ['updated_at = ?']
    const values: Array<string | number | null> = [Date.now()]
    const push = (column: string, value: string | number | null) => {
      sets.push(`${column} = ?`)
      values.push(value)
    }
    if (patch.name !== undefined) push('name', patch.name)
    if (patch.equipment !== undefined) push('equipment', patch.equipment)
    if (patch.primaryMuscles !== undefined)
      push('primary_muscles', JSON.stringify(patch.primaryMuscles))
    if (patch.secondaryMuscles !== undefined)
      push('secondary_muscles', JSON.stringify(patch.secondaryMuscles))
    if (patch.isBodyweight !== undefined) push('is_bodyweight', patch.isBodyweight ? 1 : 0)
    if (patch.forkedFromId !== undefined) push('forked_from_id', patch.forkedFromId)
    if (patch.notes !== undefined) push('notes', patch.notes)

    const result = this.db
      .prepare(`UPDATE exercises SET ${sets.join(', ')} WHERE id = ?`)
      .run(...values, id)
    if (result.changes === 0) throw new Error(`Exercise not found: ${id}`)
    return (await this.get(id))!
  }

  async resolveAlias(alias: string): Promise<string | null> {
    const row = this.db
      .prepare('SELECT exercise_id FROM exercise_aliases WHERE alias = ?')
      .get(alias) as { exercise_id: string } | undefined
    return row?.exercise_id ?? null
  }

  async addAlias(alias: ExerciseAlias): Promise<void> {
    // User mappings replace whatever held the alias before; they always win.
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM exercise_aliases WHERE alias = ?').run(alias.alias)
      this.db
        .prepare('INSERT INTO exercise_aliases (id, exercise_id, alias, source) VALUES (?, ?, ?, ?)')
        .run(newId(), alias.exerciseId, alias.alias, alias.source)
    })
  }

  async listAliases(exerciseId: string): Promise<ExerciseAlias[]> {
    const rows = this.db
      .prepare('SELECT exercise_id, alias, source FROM exercise_aliases WHERE exercise_id = ?')
      .all(exerciseId) as unknown as Array<{ exercise_id: string; alias: string; source: string }>
    return rows.map((row) => ({
      exerciseId: row.exercise_id,
      alias: row.alias,
      source: row.source as ExerciseAlias['source'],
    }))
  }
}
