import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import type { ImportedWorkout } from '@fitness/core'
import { parseFitBuffer } from './fit-import.js'
import { parseGarminZip } from './zip-import.js'

export interface FileParseResult {
  workouts: ImportedWorkout[]
  errors: Array<{ file: string; message: string }>
  skippedNonStrength: number
}

/** Reads and parses a mix of .fit files and Garmin export .zip archives. */
export async function parseImportFiles(paths: string[]): Promise<FileParseResult> {
  const result: FileParseResult = { workouts: [], errors: [], skippedNonStrength: 0 }
  for (const path of paths) {
    const file = basename(path)
    try {
      const buffer = await readFile(path)
      const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      const fileHash = createHash('sha256').update(buffer).digest('hex')
      if (path.toLowerCase().endsWith('.zip')) {
        const zip = parseGarminZip(bytes, file, fileHash)
        result.workouts.push(...zip.workouts)
        result.skippedNonStrength += zip.skippedNonStrength
      } else {
        const parsed = parseFitBuffer(bytes, file, fileHash)
        if (parsed.workout) result.workouts.push(parsed.workout)
        else result.skippedNonStrength++
      }
    } catch (error) {
      result.errors.push({ file, message: error instanceof Error ? error.message : String(error) })
    }
  }
  return result
}
