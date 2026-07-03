import { describe, expect, it } from 'vitest'
import { createApiClient, listApiMethods, type AppApi } from '../src/api-contract.js'

describe('createApiClient', () => {
  it('routes namespace.method calls through the transport with args', async () => {
    const calls: Array<{ method: string; args: unknown[] }> = []
    const client = createApiClient(async (method, args) => {
      calls.push({ method, args })
      return 'pong'
    })

    const result = await client.system.ping()

    expect(result).toBe('pong')
    expect(calls).toEqual([{ method: 'system.ping', args: [] }])
  })
})

describe('listApiMethods', () => {
  it('flattens an implementation into namespace.method entries', async () => {
    const impl = {
      system: {
        ping: async () => 'pong',
      },
    } as unknown as AppApi

    const entries = listApiMethods(impl)

    expect(entries.map(([m]) => m)).toEqual(['system.ping'])
    await expect(entries[0]?.[1]()).resolves.toBe('pong')
  })
})
