// The recap handlers called directly, with input the UI would never send.
import { describe, expect, it } from 'vitest'
import { FakeRecapWriter, InMemoryRecapDataSource, InMemoryRecapRepository, allowAllRecaps, recapPolicyAllowing } from '@/lib/core/recap/testing/fakes'
import { recapKudo } from '@/lib/core/recap/testing/kudos'
import { GetRecap } from '@/lib/core/recap/use-cases/GetRecap'
import { RegenerateRecap } from '@/lib/core/recap/use-cases/RegenerateRecap'
import { ok } from '@/lib/core/shared/result'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { admin, member, signedInAs } from '@/lib/core/shared/testing/identity'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { handleGetRecap, handleRegenerateRecap } from './recap'

const NOW = new Date('2026-12-15T15:00:00Z')
const config = { timeZone: 'America/New_York' }

const setup = (caller = admin('u-ava'), policy = allowAllRecaps, configured = true) => {
  const data = new InMemoryRecapDataSource([recapKudo('Ana', 'Ben', '2026-12-01T15:00:00Z', { message: 'You saved the release' })])
  const recaps = new InMemoryRecapRepository()
  const writer = new FakeRecapWriter(configured)
  writer.answer = ok({ highlights: ['A good month.'], quotes: ['You saved the release'] })
  const clock = new FixedClock(NOW)
  const audit = new InMemoryAuditLog()
  const identity = signedInAs(caller)
  return {
    data,
    writer,
    get: new GetRecap(identity, policy, data, recaps, writer, clock, config, audit),
    regenerate: new RegenerateRecap(identity, policy, data, recaps, writer, clock, config, audit),
  }
}

describe('getRecap handler', () => {
  it('opens the current month when no month is given and returns plain data', async () => {
    const s = setup()
    const result = await handleGetRecap(s.get, undefined)

    expect(result.ok && result.data).toMatchObject({
      month: '2026-12',
      label: 'December 2026',
      canRegenerate: true,
      summary: { state: 'ready', highlights: ['A good month.'], quotes: [{ text: 'You saved the release', from: 'Ana', to: 'Ben' }], generatedAt: NOW.toISOString() },
    })
    expect(result.ok && result.data.stats.mostHelpful).toEqual([{ name: 'Ana', peopleHelped: 1 }])
  })

  it.each([['2026-13'], ['december'], [''], [['2026-12', '2026-11']]])('refuses the month %j before the use-case', async (raw) => {
    const s = setup()
    const result = await handleGetRecap(s.get, raw as string | string[])
    expect(result).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'month' } })
    expect(s.data.calls).toHaveLength(0)
  })

  it('maps a future month to Validation and an unavailable summary to plain data', async () => {
    const s = setup()
    s.writer.answer = { ok: false, error: { _tag: 'Infrastructure', message: 'secret provider detail', name: 'x' } as never }
    expect(await handleGetRecap(s.get, '2027-01')).toMatchObject({ ok: false, error: { tag: 'Validation' } })
    const result = await handleGetRecap(s.get, '2026-12')
    expect(result.ok && result.data.summary).toEqual({ state: 'unavailable', retryAt: null })
  })
})

describe('regenerateRecap handler', () => {
  it('refuses unknown keys and a malformed month', async () => {
    const s = setup()
    expect(await handleRegenerateRecap(s.regenerate, { month: '2026-12', model: 'claude-opus-5-5' })).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'model' } })
    expect(await handleRegenerateRecap(s.regenerate, { month: '12/2026' })).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'month' } })
    expect(await handleRegenerateRecap(s.regenerate, undefined)).toMatchObject({ ok: false, error: { tag: 'Validation' } })
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('a member calling it directly gets Unauthorized and no writer call', async () => {
    const s = setup(member('u-leo'), recapPolicyAllowing('view', 'generate'))
    expect(await handleRegenerateRecap(s.regenerate, { month: '2026-12' })).toMatchObject({ ok: false, error: { tag: 'Unauthorized' } })
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('returns the new time, then Cooldown on an immediate second call', async () => {
    const s = setup()
    expect(await handleRegenerateRecap(s.regenerate, { month: '2026-12' })).toEqual({ ok: true, data: { month: '2026-12', generatedAt: NOW.toISOString() } })
    expect(await handleRegenerateRecap(s.regenerate, { month: '2026-12' })).toMatchObject({ ok: false, error: { tag: 'Cooldown' } })
  })

  it('without a writer answers Conflict', async () => {
    const s = setup(admin('u-ava'), allowAllRecaps, false)
    expect(await handleRegenerateRecap(s.regenerate, { month: '2026-12' })).toMatchObject({ ok: false, error: { tag: 'Conflict' } })
  })
})
