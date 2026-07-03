import {
  newId,
  type AppSettings,
  type Bar,
  type Plate,
  type SettingsRepository,
  type WeightUnit,
} from '@fitness/core'
import { transaction, type Db } from '../sqlite.js'

const DEFAULT_SETTINGS: AppSettings = { displayUnit: 'lb' }

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  async getSettings(): Promise<AppSettings> {
    const row = this.db.prepare("SELECT value_json FROM settings WHERE key = 'app'").get() as
      | { value_json: string }
      | undefined
    if (!row) return { ...DEFAULT_SETTINGS }
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value_json) as Partial<AppSettings>) }
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const merged = { ...(await this.getSettings()), ...patch }
    this.db
      .prepare(
        `INSERT INTO settings (key, value_json) VALUES ('app', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      )
      .run(JSON.stringify(merged))
    return merged
  }

  async listBars(): Promise<Bar[]> {
    const rows = this.db
      .prepare('SELECT id, name, weight, unit, is_default FROM bars')
      .all() as unknown as Array<{
      id: string
      name: string
      weight: number
      unit: string
      is_default: number
    }>
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      weight: row.weight,
      unit: row.unit as WeightUnit,
      isDefault: row.is_default === 1,
    }))
  }

  async saveBars(items: Bar[]): Promise<void> {
    const insert = this.db.prepare(
      'INSERT INTO bars (id, name, weight, unit, is_default) VALUES (?, ?, ?, ?, ?)',
    )
    transaction(this.db, () => {
      this.db.exec('DELETE FROM bars')
      for (const bar of items) {
        insert.run(bar.id || newId(), bar.name, bar.weight, bar.unit, bar.isDefault ? 1 : 0)
      }
    })
  }

  async listPlates(): Promise<Plate[]> {
    const rows = this.db
      .prepare('SELECT id, weight, unit, pair_count FROM plate_inventory')
      .all() as unknown as Array<{ id: string; weight: number; unit: string; pair_count: number }>
    return rows.map((row) => ({
      id: row.id,
      weight: row.weight,
      unit: row.unit as WeightUnit,
      pairCount: row.pair_count,
    }))
  }

  async savePlates(items: Plate[]): Promise<void> {
    const insert = this.db.prepare(
      'INSERT INTO plate_inventory (id, weight, unit, pair_count) VALUES (?, ?, ?, ?)',
    )
    transaction(this.db, () => {
      this.db.exec('DELETE FROM plate_inventory')
      for (const plate of items) {
        insert.run(plate.id || newId(), plate.weight, plate.unit, plate.pairCount)
      }
    })
  }
}
