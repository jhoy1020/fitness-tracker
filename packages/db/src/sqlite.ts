import { DatabaseSync } from 'node:sqlite'

/**
 * Node's built-in SQLite (also available inside Electron's main process).
 * Chosen over better-sqlite3 because it has no native-module ABI: the same
 * install works in Electron, plain Node, and vitest without rebuilds.
 */
export type Db = DatabaseSync

export function openSqlite(filePath: string): Db {
  const db = new DatabaseSync(filePath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  return db
}

export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
