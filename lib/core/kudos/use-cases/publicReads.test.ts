import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import { KudoId } from '../../shared/ids'
import { err } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import { testUserId } from '../../shared/testing/identity'
import type { PublicKudo, TopReceiver } from '../domain/types'
import { InMemoryKudoRepository } from '../testing/InMemoryKudoRepository'
import { GetLatestKudo } from './GetLatestKudo'
import { ListTopReceivers, TOP_RECEIVERS_MAX } from './ListTopReceivers'

const NY = { timeZone: 'America/New_York' }
const kudoId = KudoId('k-1')
if (!kudoId.ok) throw new Error('bad id')

const latest: PublicKudo = {
  id: kudoId.value,
  sender: { id: testUserId('u-liam'), name: 'Liam Carter', avatarUrl: null },
  receiver: { id: testUserId('u-sofia'), name: 'Sofia Martinez', avatarUrl: null },
  points: 20,
  message: '<b>Thanks</b> for pairing',
  category: 'saved_the_day',
  createdAt: new Date('2026-12-14T15:00:00Z'),
  reactions: { clap: 4, heart: 2, rocket: 1 },
}

const ranked = (name: string, points: number): TopReceiver => ({ person: { id: testUserId(`u-${name}`), name, avatarUrl: null }, points })

describe('GetLatestKudo', () => {
  it('returns the newest kudo as the repository gives it, with no viewer state', async () => {
    const kudos = new InMemoryKudoRepository()
    kudos.latestKudo = latest

    const result = await new GetLatestKudo(kudos).execute()

    expect(result).toEqual({ ok: true, value: latest })
    expect(result.ok && result.value && 'myReactions' in result.value).toBe(false)
  })

  it('returns null when there are no kudos', async () => {
    expect(await new GetLatestKudo(new InMemoryKudoRepository()).execute()).toEqual({ ok: true, value: null })
  })

  it('returns the Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    const kudos = new InMemoryKudoRepository()
    kudos.latest = async () => err(failure)

    expect(await new GetLatestKudo(kudos).execute()).toEqual({ ok: false, error: failure })
  })
})

describe('ListTopReceivers', () => {
  it('asks for the current month in the company time zone, not in UTC', async () => {
    const kudos = new InMemoryKudoRepository()
    // 03:00 UTC on Dec 1 is still Nov 30 in New York.
    await new ListTopReceivers(kudos, new FixedClock(new Date('2026-12-01T03:00:00Z')), NY).execute({ limit: 3 })

    expect(kudos.topReceiversCalls).toEqual([
      { month: { from: new Date('2026-11-01T04:00:00Z'), to: new Date('2026-12-01T05:00:00Z') }, limit: 3 },
    ])
  })

  it('returns the ranking from the repository, cut to the limit', async () => {
    const kudos = new InMemoryKudoRepository()
    kudos.ranking = [ranked('Amara', 60), ranked('Sofia', 40), ranked('Mia', 20), ranked('Noah', 10)]

    const result = await new ListTopReceivers(kudos, new FixedClock(new Date('2026-12-14T15:00:00Z')), NY).execute({ limit: 3 })

    expect(result.ok && result.value.map((r) => [r.person.name, r.points])).toEqual([
      ['Amara', 60],
      ['Sofia', 40],
      ['Mia', 20],
    ])
  })

  it.each([0, -1, 1.5, TOP_RECEIVERS_MAX + 1, Number.NaN])('rejects the limit %s as Validation without reading', async (limit) => {
    const kudos = new InMemoryKudoRepository()

    const result = await new ListTopReceivers(kudos, new FixedClock(new Date('2026-12-14T15:00:00Z')), NY).execute({ limit })

    expect(result.ok ? null : result.error._tag).toBe('Validation')
    expect(kudos.topReceiversCalls).toEqual([])
  })

  it('accepts the bounds 1 and the maximum', async () => {
    const kudos = new InMemoryKudoRepository()
    const useCase = new ListTopReceivers(kudos, new FixedClock(new Date('2026-12-14T15:00:00Z')), NY)

    expect((await useCase.execute({ limit: 1 })).ok).toBe(true)
    expect((await useCase.execute({ limit: TOP_RECEIVERS_MAX })).ok).toBe(true)
  })

  it('returns the Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    const kudos = new InMemoryKudoRepository()
    kudos.topReceivers = async () => err(failure)

    const result = await new ListTopReceivers(kudos, new FixedClock(new Date('2026-12-14T15:00:00Z')), NY).execute({ limit: 3 })

    expect(result).toEqual({ ok: false, error: failure })
  })
})
