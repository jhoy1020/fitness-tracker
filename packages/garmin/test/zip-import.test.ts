import { zipSync, strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { parseGarminZip } from '../src/zip-import.js'
import { encodeStrengthFit } from './fixtures.js'

const START = new Date('2026-06-01T15:00:00Z')

describe('parseGarminZip', () => {
  it('parses FIT files, nested zips, and matches summarizedActivities metadata', () => {
    const fit = encodeStrengthFit({
      start: START,
      sets: [{ category: 'benchPress', subtype: 1, reps: 10, weightKg: 60, startOffsetSec: 0 }],
    })
    const summarized = strToU8(
      JSON.stringify([
        {
          summarizedActivitiesExport: [
            {
              activityId: 987654,
              name: 'Push Day',
              activityType: 'strength_training',
              beginTimestamp: START.getTime() + 30_000, // within the match window
            },
          ],
        },
      ]),
    )
    const nested = zipSync({ 'activity_123.fit': fit })
    const outer = zipSync({
      'DI_CONNECT/DI-Connect-Fitness/joshua_summarizedActivities.json': summarized,
      'DI_CONNECT/DI-Connect-Uploaded-Files/upload_1.zip': nested,
      'DI_CONNECT/other/readme.txt': strToU8('hi'),
    })

    const result = parseGarminZip(outer, 'export.zip', 'hash-zip')

    expect(result.workouts).toHaveLength(1)
    const workout = result.workouts[0]!
    expect(workout.garminActivityId).toBe(987654)
    expect(workout.name).toBe('Push Day')
    expect(workout.exercises[0]!.garminCategory).toBe('BENCH_PRESS')
  })

  it('counts non-strength files as skipped without failing', () => {
    const notFit = strToU8('this is not a fit file')
    const outer = zipSync({ 'random.fit': notFit })
    const result = parseGarminZip(outer, 'export.zip', 'hash')
    expect(result.workouts).toHaveLength(0)
    expect(result.skippedNonStrength).toBe(1)
  })
})
