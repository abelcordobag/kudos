import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import { err } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'
import { InMemoryAllowanceSettingRepository } from '../testing/InMemoryAllowanceSettingRepository'
import { GetGameRules } from './GetGameRules'

const NY = { timeZone: 'America/New_York' }

describe('GetGameRules', () => {
  it('returns the configured allowance, the domain limits and the current round in the company time zone', async () => {
    const result = await new GetGameRules(new InMemoryAllowanceSettingRepository(120), new FixedClock(new Date('2026-12-14T15:00:00Z')), NY).execute()

    expect(result).toEqual({
      ok: true,
      value: {
        monthlyAllowance: 120,
        pointsMin: 5,
        pointsMax: 50,
        kudosPerReceiverPerDay: 3,
        month: '2026-12',
        resetsAt: new Date('2027-01-01T05:00:00Z'),
      },
    })
  })

  it('counts the round in the company time zone: Dec 1 03:00 UTC is still November in New York', async () => {
    const result = await new GetGameRules(new InMemoryAllowanceSettingRepository(), new FixedClock(new Date('2026-12-01T03:00:00Z')), NY).execute()

    expect(result.ok && [result.value.month, result.value.resetsAt.toISOString()]).toEqual(['2026-11', '2026-12-01T05:00:00.000Z'])
  })

  it('returns the Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    const setting: AllowanceSettingRepository = { get: async () => err(failure), set: async () => err(failure) }

    expect(await new GetGameRules(setting, new FixedClock(new Date('2026-12-14T15:00:00Z')), NY).execute()).toEqual({ ok: false, error: failure })
  })
})
