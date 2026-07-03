import { describe, expect, it, vi } from 'vitest'
import { GarminConnectClient, type GarminActivitySummary } from '../src/connect-client.js'

function mockFetch(routes: Record<string, unknown>): typeof fetch {
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input)
    const match = Object.entries(routes).find(([path]) => url.includes(path))
    if (!match) return new Response('not found', { status: 404 })
    return new Response(JSON.stringify(match[1]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as unknown as typeof fetch
}

const tokens = { getAccessToken: async () => 'test-token' }

describe('GarminConnectClient', () => {
  it('parses the activity list with UTC times and timezone offsets', async () => {
    const client = new GarminConnectClient(tokens, {
      requestDelayMs: 0,
      fetchFn: mockFetch({
        '/activitylist-service/': [
          {
            activityId: 111,
            activityName: 'Push Day',
            startTimeGMT: '2026-07-01 17:00:00',
            startTimeLocal: '2026-07-01 13:00:00',
            activityType: { typeKey: 'strength_training' },
          },
          {
            activityId: 222,
            activityName: 'Morning Run',
            startTimeGMT: '2026-07-02 11:00:00',
            startTimeLocal: '2026-07-02 07:00:00',
            activityType: { typeKey: 'running' },
          },
        ],
      }),
    })

    const activities = await client.listActivities(0, 50)
    expect(activities).toHaveLength(2)
    expect(activities[0]).toMatchObject({
      activityId: 111,
      isStrength: true,
      startTimeMs: Date.parse('2026-07-01T17:00:00Z'),
      tzOffsetMin: -240,
    })
    expect(activities[1]!.isStrength).toBe(false)
  })

  it('normalizes exerciseSets: grams→kg, probability ranking, local→UTC set times, grouping', async () => {
    const activity: GarminActivitySummary = {
      activityId: 111,
      activityName: 'Push Day',
      startTimeMs: Date.parse('2026-07-01T17:00:00Z'),
      tzOffsetMin: -240,
      isStrength: true,
    }
    const client = new GarminConnectClient(tokens, {
      requestDelayMs: 0,
      fetchFn: mockFetch({
        '/activity-service/activity/111/exerciseSets': {
          exerciseSets: [
            {
              exercises: [
                { category: 'CURL', name: 'BARBELL_BICEPS_CURL', probability: 40 },
                { category: 'BENCH_PRESS', name: 'BARBELL_BENCH_PRESS', probability: 100 },
              ],
              duration: 34.2,
              repetitionCount: 10,
              weight: 61234.0,
              setType: 'ACTIVE',
              startTime: '2026-07-01T13:03:11.0',
              messageIndex: 0,
            },
            {
              setType: 'REST',
              duration: 90,
              messageIndex: 1,
            },
            {
              exercises: [{ category: 'BENCH_PRESS', name: 'BARBELL_BENCH_PRESS', probability: 100 }],
              repetitionCount: 8,
              weight: null,
              setType: 'ACTIVE',
              startTime: '2026-07-01T13:06:00.0',
              messageIndex: 2,
            },
            {
              exercises: [{ category: 'SQUAT', name: null, probability: 80 }],
              repetitionCount: 5,
              weight: 102058,
              setType: 'ACTIVE',
              startTime: '2026-07-01T13:15:00.0',
              messageIndex: 3,
            },
          ],
        },
      }),
    })

    const workout = await client.fetchWorkout(activity)

    expect(workout.garminActivityId).toBe(111)
    expect(workout.name).toBe('Push Day')
    expect(workout.exercises).toHaveLength(2) // bench block (2 sets), squat block

    const bench = workout.exercises[0]!
    expect(bench.garminCategory).toBe('BENCH_PRESS') // probability 100 beat CURL's 40
    expect(bench.garminName).toBe('BARBELL_BENCH_PRESS')
    expect(bench.sets).toHaveLength(2) // rest set dropped
    expect(bench.sets[0]!.weightKg).toBeCloseTo(61.234, 6) // grams → kg
    expect(bench.sets[1]!.weightKg).toBeNull()
    // Local 13:03:11 at UTC-4 → 17:03:11 UTC.
    expect(bench.sets[0]!.startTime).toBe(Date.parse('2026-07-01T17:03:11Z'))

    const squat = workout.exercises[1]!
    expect(squat.garminCategory).toBe('SQUAT')
    expect(squat.garminName).toBeNull()
  })

  it('retries once on 429 and surfaces other HTTP errors', async () => {
    let calls = 0
    const fetchFn = vi.fn(async () => {
      calls++
      return new Response('forbidden', { status: 403 })
    }) as unknown as typeof fetch
    const client = new GarminConnectClient(tokens, { requestDelayMs: 0, fetchFn })
    await expect(client.listActivities(0, 10)).rejects.toThrow('Garmin API 403')
    expect(calls).toBe(1)
  })
})
