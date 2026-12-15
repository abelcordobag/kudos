import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { InMemoryAllowanceSettingRepository } from '../../allowance/testing/InMemoryAllowanceSettingRepository'
import { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import { member, nobodySignedIn, signedInAs, testUserId } from '../../shared/testing/identity'
import { InMemoryUserRepository } from '../../user/testing/InMemoryUserRepository'
import type { KudoPolicy } from '../ports/KudoPolicy'
import { InMemoryKudoRepository } from '../testing/InMemoryKudoRepository'
import { allowAllKudos, denyAllKudos } from '../testing/fakes'
import { GiveKudo, type GiveKudoInput } from './GiveKudo'

const NY = 'America/New_York'
const sender = member('u-sender')
const receiverId = testUserId('u-receiver')
const otherId = testUserId('u-other')

const setup = (over: { identity?: IdentityProvider; policy?: KudoPolicy; allowance?: number; at?: string } = {}) => {
  const kudos = new InMemoryKudoRepository()
  const users = new InMemoryUserRepository().add(sender.id).add(receiverId).add(otherId)
  const allowance = new InMemoryAllowanceSettingRepository(over.allowance ?? 100)
  const clock = new FixedClock(new Date(over.at ?? '2026-12-14T15:00:00Z'))
  const useCase = new GiveKudo(over.identity ?? signedInAs(sender), over.policy ?? allowAllKudos, users, kudos, allowance, clock, {
    timeZone: NY,
  }, new InMemoryAuditLog())
  return { useCase, kudos, users, allowance, clock }
}

const kudo = (over: Partial<GiveKudoInput> = {}): GiveKudoInput => ({
  receiverId,
  points: 10,
  message: 'Thanks for the help!',
  category: 'saved_the_day',
  ...over,
})

describe('GiveKudo', () => {
  it('stores the kudo with the caller as sender and the clock time', async () => {
    const { useCase, kudos, clock } = setup()

    const result = await useCase.execute(kudo())

    expect(result.ok).toBe(true)
    expect(kudos.kudos).toEqual([
      { id: 'k-1', senderId: sender.id, receiverId, points: 10, message: 'Thanks for the help!', category: 'saved_the_day', createdAt: clock.now() },
    ])
  })

  it('takes the sender from the IdentityProvider, never from the input', async () => {
    const { useCase, kudos } = setup()

    await useCase.execute({ ...kudo(), senderId: otherId } as GiveKudoInput)

    expect(kudos.kudos[0]?.senderId).toBe(sender.id)
  })

  it('returns Unauthorized and stores nothing without a caller', async () => {
    const { useCase, kudos } = setup({ identity: nobodySignedIn })

    const result = await useCase.execute(kudo())

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(kudos.kudos).toHaveLength(0)
  })

  it('returns Unauthorized and stores nothing when the policy denies', async () => {
    const { useCase, kudos } = setup({ policy: denyAllKudos })

    const result = await useCase.execute(kudo())

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(kudos.kudos).toHaveLength(0)
  })

  it('asks the policy for the "give" action', async () => {
    const asked: string[] = []
    const { useCase } = setup({ policy: { can: (_caller, action) => (asked.push(action), true) } })

    await useCase.execute(kudo())

    expect(asked).toEqual(['give'])
  })

  it('returns SelfKudo and stores nothing for a kudo to oneself', async () => {
    const { useCase, kudos } = setup()

    const result = await useCase.execute(kudo({ receiverId: sender.id }))

    expect(result.ok === false && result.error._tag).toBe('SelfKudo')
    expect(kudos.kudos).toHaveLength(0)
  })

  it.each([
    ['points', { points: 4 }],
    ['points', { points: 51 }],
    ['message', { message: '' }],
    ['message', { message: 'x'.repeat(281) }],
    ['category', { category: 'unknown' }],
  ])('returns Validation naming %s and stores nothing', async (field, change) => {
    const { useCase, kudos } = setup()

    const result = await useCase.execute(kudo(change))

    expect(result.ok === false && result.error._tag).toBe('Validation')
    expect(result.ok === false && result.error._tag === 'Validation' && result.error.field).toBe(field)
    expect(kudos.kudos).toHaveLength(0)
  })

  it('returns NotFound for a receiver that does not exist or is soft-deleted', async () => {
    const { useCase, users, kudos } = setup()
    users.softDelete(otherId)

    const missing = await useCase.execute(kudo({ receiverId: testUserId('u-nobody') }))
    const deleted = await useCase.execute(kudo({ receiverId: otherId }))

    expect(missing.ok === false && missing.error._tag).toBe('NotFound')
    expect(deleted.ok === false && deleted.error._tag).toBe('NotFound')
    expect(kudos.kudos).toHaveLength(0)
  })

  describe('daily limit per receiver', () => {
    it('allows the 3rd kudo of the day, rejects the 4th, and allows one the next day', async () => {
      const { useCase, kudos, clock } = setup()

      const results = []
      for (let i = 0; i < 4; i++) results.push(await useCase.execute(kudo({ points: 5 })))
      clock.set(new Date('2026-12-15T15:00:00Z'))
      const nextDay = await useCase.execute(kudo({ points: 5 }))

      expect(results.slice(0, 3).every((r) => r.ok)).toBe(true)
      expect(results[3]?.ok === false && results[3].error._tag).toBe('DailyLimitReached')
      expect(nextDay.ok).toBe(true)
      expect(kudos.kudos).toHaveLength(4)
    })

    it('counts per receiver: a 4th kudo to someone else the same day is fine', async () => {
      const { useCase } = setup()
      for (let i = 0; i < 3; i++) await useCase.execute(kudo({ points: 5 }))

      const toOther = await useCase.execute(kudo({ points: 5, receiverId: otherId }))

      expect(toOther.ok).toBe(true)
    })

    it('uses the company day: 23:30 and 00:30 in New York are different days on the same UTC date', async () => {
      const { useCase, clock } = setup({ at: '2026-12-15T04:30:00Z' }) // Dec 14, 23:30 in New York
      for (let i = 0; i < 3; i++) await useCase.execute(kudo({ points: 5 }))

      clock.set(new Date('2026-12-15T05:30:00Z')) // Dec 15, 00:30 in New York
      const afterMidnight = await useCase.execute(kudo({ points: 5 }))

      expect(afterMidnight.ok).toBe(true)
    })
  })

  describe('monthly allowance', () => {
    it('returns AllowanceExceeded with what is left, and the allowance is unchanged', async () => {
      const { useCase, kudos } = setup()
      await useCase.execute(kudo({ points: 50 }))
      await useCase.execute(kudo({ points: 40, receiverId: otherId }))

      const result = await useCase.execute(kudo({ points: 15, receiverId: otherId }))

      expect(result.ok === false && result.error._tag).toBe('AllowanceExceeded')
      expect(result.ok === false && result.error._tag === 'AllowanceExceeded' && result.error.remaining).toBe(10)
      expect(kudos.kudos.reduce((sum, k) => sum + k.points, 0)).toBe(90)
    })

    it('lets the sender spend exactly what is left', async () => {
      const { useCase } = setup()
      await useCase.execute(kudo({ points: 50 }))
      await useCase.execute(kudo({ points: 40, receiverId: otherId }))

      const result = await useCase.execute(kudo({ points: 10, receiverId: otherId }))

      expect(result.ok).toBe(true)
    })

    it('starts the new month with the full allowance: nothing rolls over, received points stay', async () => {
      const { useCase, kudos, clock } = setup({ at: '2026-11-20T15:00:00Z' })
      await useCase.execute(kudo({ points: 30 }))
      const receivedBefore = kudos.receivedPoints(receiverId)

      clock.set(new Date('2026-12-01T05:00:00Z')) // Dec 1, 00:00 in New York
      const firstDay = await useCase.execute(kudo({ points: 50, receiverId: otherId }))
      const second = await useCase.execute(kudo({ points: 50, receiverId: otherId }))
      const third = await useCase.execute(kudo({ points: 5, receiverId: otherId }))

      expect(firstDay.ok && second.ok).toBe(true)
      expect(third.ok === false && third.error._tag).toBe('AllowanceExceeded')
      expect(kudos.receivedPoints(receiverId)).toBe(receivedBefore)
    })

    it('uses the company month: 22:00 on Nov 30 in New York (already December in UTC) still spends November', async () => {
      const { useCase, kudos, clock } = setup({ at: '2026-11-15T15:00:00Z' })
      await useCase.execute(kudo({ points: 50 }))
      await useCase.execute(kudo({ points: 50, receiverId: otherId }))

      clock.set(new Date('2026-12-01T03:00:00Z')) // Nov 30, 22:00 in New York
      const stillNovember = await useCase.execute(kudo({ points: 5, receiverId: otherId }))
      clock.set(new Date('2026-12-01T05:00:00Z')) // Dec 1, 00:00 in New York
      const december = await useCase.execute(kudo({ points: 5, receiverId: otherId }))

      expect(stillNovember.ok === false && stillNovember.error._tag).toBe('AllowanceExceeded')
      expect(december.ok).toBe(true)
      expect(kudos.kudos).toHaveLength(3)
    })

    it('applies a lowered allowance at once and never goes negative', async () => {
      const { useCase, allowance, clock } = setup()
      await useCase.execute(kudo({ points: 50 }))
      await allowance.set(40, sender.id, clock.now())

      const result = await useCase.execute(kudo({ points: 5, receiverId: otherId }))

      expect(result.ok === false && result.error._tag === 'AllowanceExceeded' && result.error.remaining).toBe(0)
    })
  })

  it('returns Infrastructure errors instead of throwing', async () => {
    const { useCase, kudos } = setup()
    kudos.insertWithinLimits = async () => err(new InfrastructureError('disk full'))

    const result = await useCase.execute(kudo())

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
