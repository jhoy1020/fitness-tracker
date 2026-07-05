import { newId, UNMAPPED_EXERCISE_ID } from '@fitness/core'
import { transaction, type Db } from '../sqlite.js'
import { SEED_EXERCISES } from './exercises.js'

/**
 * Reserved placeholder that imported exercises attach to when their Garmin
 * key doesn't resolve. Ensured on every boot (not just first run).
 */
export function ensureUnmappedExercise(sqlite: Db): void {
  sqlite
    .prepare(
      `INSERT OR IGNORE INTO exercises (id, name, equipment, primary_muscles, secondary_muscles, is_bodyweight, is_custom, forked_from_id, notes, created_at, updated_at)
       VALUES (?, 'Unmapped (Garmin)', 'other', '[]', '[]', 0, 0, NULL, 'Imported sets whose Garmin exercise has not been mapped yet.', ?, ?)`,
    )
    .run(UNMAPPED_EXERCISE_ID, Date.now(), Date.now())
}

/**
 * Ensures every built-in exercise (and its aliases/keywords) exists, inserting
 * any that are missing by name. Runs on every boot so new library additions
 * back-fill into existing databases without disturbing user data.
 */
export function ensureExerciseLibrary(sqlite: Db): void {
  const insertExercise = sqlite.prepare(
    `INSERT INTO exercises (id, name, equipment, primary_muscles, secondary_muscles, is_bodyweight, is_custom, forked_from_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?)`,
  )
  const findByName = sqlite.prepare('SELECT id FROM exercises WHERE name = ?')
  const insertAlias = sqlite.prepare(
    'INSERT OR IGNORE INTO exercise_aliases (id, exercise_id, alias, source) VALUES (?, ?, ?, ?)',
  )
  const now = Date.now()
  transaction(sqlite, () => {
    for (const seed of SEED_EXERCISES) {
      let id = (findByName.get(seed.name) as { id: string } | undefined)?.id
      if (!id) {
        id = newId()
        insertExercise.run(
          id,
          seed.name,
          seed.equipment,
          JSON.stringify(seed.primary),
          JSON.stringify(seed.secondary),
          seed.bodyweight ? 1 : 0,
          now,
          now,
        )
      }
      // Text alias (name + keywords) for search and fuzzy import matching.
      insertAlias.run(newId(), id, `text:${seed.name.toLowerCase()}`, 'builtin')
      for (const keyword of seed.keywords ?? []) {
        insertAlias.run(newId(), id, `text:${keyword.toLowerCase()}`, 'builtin')
      }
      for (const alias of seed.garminAliases ?? []) {
        insertAlias.run(newId(), id, alias, 'garmin-builtin')
      }
    }
  })
}

/** Seeds the built-in exercise library and default gym equipment on first run. */
export function seedIfEmpty(sqlite: Db): void {
  ensureExerciseLibrary(sqlite)

  const barCount = (sqlite.prepare('SELECT COUNT(*) AS n FROM bars').get() as { n: number }).n
  if (barCount === 0) {
    const insertBar = sqlite.prepare(
      'INSERT INTO bars (id, name, weight, unit, is_default) VALUES (?, ?, ?, ?, ?)',
    )
    insertBar.run(newId(), 'Olympic Bar (45 lb)', 45, 'lb', 1)
    insertBar.run(newId(), 'EZ Curl Bar (25 lb)', 25, 'lb', 0)
  }

  const plateCount = (
    sqlite.prepare('SELECT COUNT(*) AS n FROM plate_inventory').get() as { n: number }
  ).n
  if (plateCount === 0) {
    const insertPlate = sqlite.prepare(
      'INSERT INTO plate_inventory (id, weight, unit, pair_count) VALUES (?, ?, ?, ?)',
    )
    const defaults: Array<[number, number]> = [
      [45, 4],
      [35, 2],
      [25, 2],
      [10, 4],
      [5, 2],
      [2.5, 2],
    ]
    for (const [weight, pairs] of defaults) {
      insertPlate.run(newId(), weight, 'lb', pairs)
    }
  }
}
