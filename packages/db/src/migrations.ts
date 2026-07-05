import { transaction, type Db } from './sqlite.js'

/**
 * Migrations are embedded SQL strings (not files on disk) so they survive
 * bundling into the Electron main process. Keep schema.ts in sync — it is the
 * typed mirror of what these migrations create.
 */
const MIGRATIONS: Array<{ id: string; sql: string }> = [
  {
    id: '0001_initial',
    sql: `
CREATE TABLE exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  equipment TEXT NOT NULL,
  primary_muscles TEXT NOT NULL,
  secondary_muscles TEXT NOT NULL,
  is_bodyweight INTEGER NOT NULL DEFAULT 0,
  is_custom INTEGER NOT NULL DEFAULT 0,
  forked_from_id TEXT,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE exercise_aliases (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_alias_unique ON exercise_aliases(alias);

CREATE TABLE workouts (
  id TEXT PRIMARY KEY,
  start_time INTEGER NOT NULL,
  end_time INTEGER,
  tz_offset_min INTEGER,
  name TEXT,
  notes TEXT,
  source TEXT NOT NULL,
  garmin_activity_id INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_workouts_garmin_activity ON workouts(garmin_activity_id);
CREATE INDEX idx_workouts_start_time ON workouts(start_time);

CREATE TABLE workout_exercises (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  order_index INTEGER NOT NULL,
  superset_group_id TEXT,
  raw_garmin_category TEXT,
  raw_garmin_name TEXT,
  notes TEXT
);
CREATE INDEX idx_we_workout ON workout_exercises(workout_id);
CREATE INDEX idx_we_exercise ON workout_exercises(exercise_id);

CREATE TABLE sets (
  id TEXT PRIMARY KEY,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  set_type TEXT NOT NULL DEFAULT 'working',
  weight_kg REAL,
  reps INTEGER,
  target_weight_kg REAL,
  target_reps INTEGER,
  rpe REAL,
  is_completed INTEGER NOT NULL DEFAULT 1,
  duration_sec REAL,
  start_time INTEGER,
  source TEXT NOT NULL DEFAULT 'manual',
  garmin_message_index INTEGER
);
CREATE INDEX idx_sets_we ON sets(workout_exercise_id);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  target_value REAL NOT NULL,
  at_weight_kg REAL,
  target_date INTEGER,
  start_value REAL,
  start_date INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  achieved_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE progression_state (
  exercise_id TEXT PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
  scheme TEXT NOT NULL,
  config_json TEXT NOT NULL,
  state_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE records_cache (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL,
  rep_count INTEGER,
  value REAL NOT NULL,
  weight_kg REAL,
  set_id TEXT,
  workout_id TEXT NOT NULL,
  achieved_at INTEGER NOT NULL
);
CREATE INDEX idx_records_exercise ON records_cache(exercise_id);

CREATE TABLE sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE imported_files (
  file_hash TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  imported_at INTEGER NOT NULL,
  workout_ids TEXT NOT NULL
);

CREATE TABLE bars (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  weight REAL NOT NULL,
  unit TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE plate_inventory (
  id TEXT PRIMARY KEY,
  weight REAL NOT NULL,
  unit TEXT NOT NULL,
  pair_count INTEGER NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
`,
  },
  {
    // rep-scheme goals (e.g. "5x5 @ 225"): reps_per_set is the reps required
    // per set; target_value holds the target set count.
    id: '0002_goal_reps_per_set',
    sql: `ALTER TABLE goals ADD COLUMN reps_per_set INTEGER;`,
  },
]

export function runMigrations(db: Db): void {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)')
  const applied = new Set(
    (db.prepare('SELECT id FROM _migrations').all() as unknown as Array<{ id: string }>).map(
      (r) => r.id,
    ),
  )
  const insert = db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)')
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue
    transaction(db, () => {
      db.exec(migration.sql)
      insert.run(migration.id, Date.now())
    })
  }
}
