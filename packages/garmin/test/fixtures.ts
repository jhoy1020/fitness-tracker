import { Encoder, Profile } from '@garmin/fitsdk'
import { FIT_EPOCH_MS } from '../src/fit-import.js'

export interface FixtureSet {
  /** camelCase profile enum, e.g. 'benchPress'; undefined leaves category unset. */
  category?: string | number
  /** Numeric subtype (the decoder returns numbers for category_subtype). */
  subtype?: number
  reps?: number
  weightKg?: number
  setType?: 'active' | 'rest'
  startOffsetSec: number
  durationSec?: number
}

export interface FixtureOptions {
  start: Date
  sets: FixtureSet[]
  tzOffsetHours?: number
  totalSec?: number
}

/** Encodes a synthetic strength-training FIT activity for tests. */
export function encodeStrengthFit(options: FixtureOptions): Uint8Array {
  const { start, sets, tzOffsetHours = 0, totalSec = 3600 } = options
  const encoder = new Encoder()

  encoder.writeMesg({
    mesgNum: Profile.MesgNum['FILE_ID']!,
    type: 'activity',
    manufacturer: 'garmin',
    product: 0,
    timeCreated: start,
    serialNumber: 1234,
  })

  sets.forEach((set, index) => {
    const startTime = new Date(start.getTime() + set.startOffsetSec * 1000)
    const mesg: Record<string, unknown> = {
      mesgNum: Profile.MesgNum['SET']!,
      timestamp: new Date(startTime.getTime() + (set.durationSec ?? 30) * 1000),
      startTime,
      duration: set.durationSec ?? 30,
      setType: set.setType ?? 'active',
      messageIndex: index,
    }
    if (set.reps !== undefined) mesg['repetitions'] = set.reps
    if (set.weightKg !== undefined) mesg['weight'] = set.weightKg
    if (set.category !== undefined) mesg['category'] = [set.category]
    if (set.subtype !== undefined) mesg['categorySubtype'] = [set.subtype]
    encoder.writeMesg(mesg)
  })

  const end = new Date(start.getTime() + totalSec * 1000)
  encoder.writeMesg({
    mesgNum: Profile.MesgNum['SESSION']!,
    timestamp: end,
    startTime: start,
    totalElapsedTime: totalSec,
    sport: 'training',
    subSport: 'strengthTraining',
  })
  encoder.writeMesg({
    mesgNum: Profile.MesgNum['ACTIVITY']!,
    timestamp: end,
    localTimestamp: Math.round((end.getTime() - FIT_EPOCH_MS) / 1000) + tzOffsetHours * 3600,
    numSessions: 1,
  })

  return encoder.close()
}
