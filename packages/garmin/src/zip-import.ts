import { unzipSync } from 'fflate'
import type { ImportedWorkout } from '@fitness/core'
import { parseFitBuffer } from './fit-import.js'

interface SummarizedActivity {
  activityId: number
  name: string | null
  /** Epoch ms UTC. */
  beginTimestamp: number
}

/** Matching window between a FIT session start and a summarized activity. */
const MATCH_WINDOW_MS = 3 * 60 * 1000

/**
 * summarizedActivities.json layout has shifted between export versions, so we
 * search the JSON tree for anything that looks like an activity summary.
 */
export function extractSummarizedActivities(json: unknown): SummarizedActivity[] {
  const found: SummarizedActivity[] = []
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item)
      return
    }
    if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>
      if (typeof record['activityId'] === 'number' && typeof record['beginTimestamp'] === 'number') {
        found.push({
          activityId: record['activityId'],
          name: typeof record['name'] === 'string' ? record['name'] : null,
          beginTimestamp: record['beginTimestamp'],
        })
        return
      }
      for (const value of Object.values(record)) visit(value)
    }
  }
  visit(json)
  return found
}

export interface ZipParseResult {
  workouts: ImportedWorkout[]
  /** FIT files in the archive that were not strength activities. */
  skippedNonStrength: number
}

/**
 * Parses a Garmin DI_CONNECT full-account export (or any zip of FIT files).
 * Uploaded activities are usually nested zips each containing one FIT file.
 * Strength workouts are matched to summarizedActivities.json entries by start
 * time to recover the Garmin activity id and name.
 */
export function parseGarminZip(buffer: Uint8Array, sourceFile: string, fileHash: string): ZipParseResult {
  const entries = unzipSync(buffer)
  const workouts: ImportedWorkout[] = []
  const summarized: SummarizedActivity[] = []
  let skippedNonStrength = 0

  const handleFit = (bytes: Uint8Array, entryName: string): void => {
    try {
      const parsed = parseFitBuffer(bytes, `${sourceFile}!${entryName}`, fileHash)
      if (parsed.workout) workouts.push(parsed.workout)
      else skippedNonStrength++
    } catch {
      skippedNonStrength++
    }
  }

  for (const [name, bytes] of Object.entries(entries)) {
    const lower = name.toLowerCase()
    if (lower.endsWith('.fit')) {
      handleFit(bytes, name)
    } else if (lower.endsWith('.zip')) {
      try {
        const nested = unzipSync(bytes)
        for (const [nestedName, nestedBytes] of Object.entries(nested)) {
          if (nestedName.toLowerCase().endsWith('.fit')) handleFit(nestedBytes, `${name}!${nestedName}`)
        }
      } catch {
        // Not a readable nested archive; skip.
      }
    } else if (lower.includes('summarizedactivities') && lower.endsWith('.json')) {
      try {
        summarized.push(...extractSummarizedActivities(JSON.parse(new TextDecoder().decode(bytes))))
      } catch {
        // Malformed summary file; FIT parsing still works without it.
      }
    }
  }

  for (const workout of workouts) {
    const match = summarized.find(
      (activity) => Math.abs(activity.beginTimestamp - workout.startTime) <= MATCH_WINDOW_MS,
    )
    if (match) {
      workout.garminActivityId = match.activityId
      workout.name = workout.name ?? match.name
    }
  }

  return { workouts, skippedNonStrength }
}
