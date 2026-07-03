import { transaction, type Db } from '../sqlite.js'
import type {
  LastPerformance,
  RecordSetEntry,
  VolumeSetEntry,
  Workout,
  WorkoutExercise,
  WorkoutRepository,
  WorkoutSet,
  WorkoutSummary,
} from '@fitness/core'

interface WorkoutRow {
  id: string
  start_time: number
  end_time: number | null
  tz_offset_min: number | null
  name: string | null
  notes: string | null
  source: string
  garmin_activity_id: number | null
  created_at: number
  updated_at: number
}

interface WorkoutExerciseRow {
  id: string
  workout_id: string
  exercise_id: string
  order_index: number
  superset_group_id: string | null
  raw_garmin_category: string | null
  raw_garmin_name: string | null
  notes: string | null
}

interface SetRow {
  id: string
  workout_exercise_id: string
  order_index: number
  set_type: string
  weight_kg: number | null
  reps: number | null
  target_weight_kg: number | null
  target_reps: number | null
  rpe: number | null
  is_completed: number
  duration_sec: number | null
  start_time: number | null
  source: string
  garmin_message_index: number | null
}

function setToDomain(row: SetRow): WorkoutSet {
  return {
    id: row.id,
    setType: row.set_type as WorkoutSet['setType'],
    weightKg: row.weight_kg,
    reps: row.reps,
    targetWeightKg: row.target_weight_kg,
    targetReps: row.target_reps,
    rpe: row.rpe,
    isCompleted: row.is_completed === 1,
    durationSec: row.duration_sec,
    startTime: row.start_time,
    source: row.source as WorkoutSet['source'],
    garminMessageIndex: row.garmin_message_index,
  }
}

/**
 * Uses raw better-sqlite3 for the aggregate reads/writes — the queries are
 * join-heavy and the whole-aggregate save is simplest as prepared statements
 * in one transaction.
 */
export class SqliteWorkoutRepository implements WorkoutRepository {
  constructor(private readonly sqlite: Db) {}

  async listSummaries(opts?: { limit?: number; offset?: number }): Promise<WorkoutSummary[]> {
    const rows = this.sqlite
      .prepare(
        `SELECT w.id, w.start_time, w.name, w.source,
                COUNT(DISTINCT we.id) AS exercise_count,
                COUNT(s.id) AS set_count,
                COALESCE(SUM(CASE WHEN s.set_type != 'warmup' THEN COALESCE(s.weight_kg, 0) * COALESCE(s.reps, 0) ELSE 0 END), 0) AS total_volume_kg
         FROM workouts w
         LEFT JOIN workout_exercises we ON we.workout_id = w.id
         LEFT JOIN sets s ON s.workout_exercise_id = we.id
         GROUP BY w.id
         ORDER BY w.start_time DESC
         LIMIT ? OFFSET ?`,
      )
      .all(opts?.limit ?? 100, opts?.offset ?? 0) as Array<{
      id: string
      start_time: number
      name: string | null
      source: string
      exercise_count: number
      set_count: number
      total_volume_kg: number
    }>
    return rows.map((row) => ({
      id: row.id,
      startTime: row.start_time,
      name: row.name,
      source: row.source as WorkoutSummary['source'],
      exerciseCount: row.exercise_count,
      setCount: row.set_count,
      totalVolumeKg: row.total_volume_kg,
    }))
  }

  async get(id: string): Promise<Workout | null> {
    const workout = this.sqlite.prepare('SELECT * FROM workouts WHERE id = ?').get(id) as
      | WorkoutRow
      | undefined
    if (!workout) return null

    const exerciseRows = this.sqlite
      .prepare('SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY order_index')
      .all(id) as unknown as WorkoutExerciseRow[]
    const setStmt = this.sqlite.prepare(
      'SELECT * FROM sets WHERE workout_exercise_id = ? ORDER BY order_index',
    )

    const exercises: WorkoutExercise[] = exerciseRows.map((we) => ({
      id: we.id,
      exerciseId: we.exercise_id,
      orderIndex: we.order_index,
      supersetGroupId: we.superset_group_id,
      rawGarminCategory: we.raw_garmin_category,
      rawGarminName: we.raw_garmin_name,
      notes: we.notes,
      sets: (setStmt.all(we.id) as unknown as SetRow[]).map(setToDomain),
    }))

    return {
      id: workout.id,
      startTime: workout.start_time,
      endTime: workout.end_time,
      tzOffsetMin: workout.tz_offset_min,
      name: workout.name,
      notes: workout.notes,
      source: workout.source as Workout['source'],
      garminActivityId: workout.garmin_activity_id,
      exercises,
      createdAt: workout.created_at,
      updatedAt: workout.updated_at,
    }
  }

  async save(workout: Workout): Promise<void> {
    const upsertWorkout = this.sqlite.prepare(
      `INSERT INTO workouts (id, start_time, end_time, tz_offset_min, name, notes, source, garmin_activity_id, created_at, updated_at)
       VALUES (@id, @start_time, @end_time, @tz_offset_min, @name, @notes, @source, @garmin_activity_id, @created_at, @updated_at)
       ON CONFLICT(id) DO UPDATE SET
         start_time = @start_time, end_time = @end_time, tz_offset_min = @tz_offset_min,
         name = @name, notes = @notes, source = @source,
         garmin_activity_id = @garmin_activity_id, updated_at = @updated_at`,
    )
    const deleteExercises = this.sqlite.prepare(
      'DELETE FROM workout_exercises WHERE workout_id = ?',
    )
    const insertExercise = this.sqlite.prepare(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, order_index, superset_group_id, raw_garmin_category, raw_garmin_name, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    const insertSet = this.sqlite.prepare(
      `INSERT INTO sets (id, workout_exercise_id, order_index, set_type, weight_kg, reps, target_weight_kg, target_reps, rpe, is_completed, duration_sec, start_time, source, garmin_message_index)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )

    transaction(this.sqlite, () => {
      upsertWorkout.run({
        id: workout.id,
        start_time: workout.startTime,
        end_time: workout.endTime,
        tz_offset_min: workout.tzOffsetMin,
        name: workout.name,
        notes: workout.notes,
        source: workout.source,
        garmin_activity_id: workout.garminActivityId,
        created_at: workout.createdAt,
        updated_at: Date.now(),
      })
      // Replace children wholesale; sets cascade with their parent rows.
      deleteExercises.run(workout.id)
      for (const we of workout.exercises) {
        insertExercise.run(
          we.id,
          workout.id,
          we.exerciseId,
          we.orderIndex,
          we.supersetGroupId,
          we.rawGarminCategory,
          we.rawGarminName,
          we.notes,
        )
        for (let i = 0; i < we.sets.length; i++) {
          const set = we.sets[i]!
          insertSet.run(
            set.id,
            we.id,
            i,
            set.setType,
            set.weightKg,
            set.reps,
            set.targetWeightKg,
            set.targetReps,
            set.rpe,
            set.isCompleted ? 1 : 0,
            set.durationSec,
            set.startTime,
            set.source,
            set.garminMessageIndex,
          )
        }
      }
    })
  }

  async delete(id: string): Promise<void> {
    this.sqlite.prepare('DELETE FROM workouts WHERE id = ?').run(id)
  }

  async exerciseIdsIn(workoutId: string): Promise<string[]> {
    const rows = this.sqlite
      .prepare('SELECT DISTINCT exercise_id FROM workout_exercises WHERE workout_id = ?')
      .all(workoutId) as Array<{ exercise_id: string }>
    return rows.map((r) => r.exercise_id)
  }

  async lastPerformance(exerciseId: string, beforeStartTime: number): Promise<LastPerformance | null> {
    const workout = this.sqlite
      .prepare(
        `SELECT DISTINCT w.id, w.start_time
         FROM workouts w
         JOIN workout_exercises we ON we.workout_id = w.id
         WHERE we.exercise_id = ? AND w.start_time < ?
         ORDER BY w.start_time DESC
         LIMIT 1`,
      )
      .get(exerciseId, beforeStartTime) as { id: string; start_time: number } | undefined
    if (!workout) return null

    const setRows = this.sqlite
      .prepare(
        `SELECT s.* FROM sets s
         JOIN workout_exercises we ON we.id = s.workout_exercise_id
         WHERE we.workout_id = ? AND we.exercise_id = ?
         ORDER BY we.order_index, s.order_index`,
      )
      .all(workout.id, exerciseId) as unknown as SetRow[]

    return {
      workoutId: workout.id,
      startTime: workout.start_time,
      sets: setRows.map(setToDomain),
    }
  }

  async findByGarminActivityId(garminActivityId: number): Promise<string | null> {
    const row = this.sqlite
      .prepare('SELECT id FROM workouts WHERE garmin_activity_id = ?')
      .get(garminActivityId) as { id: string } | undefined
    return row?.id ?? null
  }

  async findNearStartTime(
    startTime: number,
    windowMs: number,
  ): Promise<Array<{ id: string; startTime: number }>> {
    const rows = this.sqlite
      .prepare('SELECT id, start_time FROM workouts WHERE start_time BETWEEN ? AND ?')
      .all(startTime - windowMs, startTime + windowMs) as unknown as Array<{
      id: string
      start_time: number
    }>
    return rows.map((row) => ({ id: row.id, startTime: row.start_time }))
  }

  async volumeEntries(exerciseId?: string): Promise<VolumeSetEntry[]> {
    const where = exerciseId ? 'WHERE we.exercise_id = ? AND s.is_completed = 1' : 'WHERE s.is_completed = 1'
    const stmt = this.sqlite.prepare(
      `SELECT we.exercise_id, w.id AS workout_id, w.start_time, w.tz_offset_min, s.set_type, s.weight_kg, s.reps
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       ${where}`,
    )
    const rows = (exerciseId ? stmt.all(exerciseId) : stmt.all()) as unknown as Array<{
      exercise_id: string
      workout_id: string
      start_time: number
      tz_offset_min: number | null
      set_type: string
      weight_kg: number | null
      reps: number | null
    }>
    return rows.map((row) => ({
      exerciseId: row.exercise_id,
      workoutId: row.workout_id,
      achievedAt: row.start_time,
      tzOffsetMin: row.tz_offset_min,
      setType: row.set_type as VolumeSetEntry['setType'],
      weightKg: row.weight_kg,
      reps: row.reps,
    }))
  }

  async exerciseIdsWithSets(): Promise<string[]> {
    const rows = this.sqlite
      .prepare(
        `SELECT DISTINCT we.exercise_id FROM workout_exercises we
         JOIN sets s ON s.workout_exercise_id = we.id`,
      )
      .all() as unknown as Array<{ exercise_id: string }>
    return rows.map((r) => r.exercise_id)
  }

  async recordEntries(exerciseId: string): Promise<RecordSetEntry[]> {
    const rows = this.sqlite
      .prepare(
        `SELECT s.id AS set_id, w.id AS workout_id, w.start_time, s.set_type, s.weight_kg, s.reps
         FROM sets s
         JOIN workout_exercises we ON we.id = s.workout_exercise_id
         JOIN workouts w ON w.id = we.workout_id
         WHERE we.exercise_id = ? AND s.is_completed = 1`,
      )
      .all(exerciseId) as Array<{
      set_id: string
      workout_id: string
      start_time: number
      set_type: string
      weight_kg: number | null
      reps: number | null
    }>
    return rows.map((row) => ({
      setId: row.set_id,
      workoutId: row.workout_id,
      achievedAt: row.start_time,
      setType: row.set_type as RecordSetEntry['setType'],
      weightKg: row.weight_kg,
      reps: row.reps,
    }))
  }
}
