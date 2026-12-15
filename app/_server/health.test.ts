import { describe, expect, it } from 'vitest'
import { CheckHealth } from '@/lib/core/shared/CheckHealth'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok } from '@/lib/core/shared/result'
import { handleHealthCheck } from './health'

describe('handleHealthCheck', () => {
  it('answers 200 when the database is reachable', async () => {
    const response = await handleHealthCheck(new CheckHealth({ check: async () => ok(undefined) }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('answers 503 without details when it is not', async () => {
    const response = await handleHealthCheck(new CheckHealth({ check: async () => err(new InfrastructureError('SQLITE_CANTOPEN /data/kudos.db')) }))

    expect(response.status).toBe(503)
    expect(await response.text()).toBe('{"status":"unavailable"}')
  })
})
