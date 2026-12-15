// Server actions called directly, with input the UI would never send. Every
// rule must still be rejected: by the schema (shape) or by the use-case (rules).
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { InMemoryAllowanceSettingRepository } from '@/lib/core/allowance/testing/InMemoryAllowanceSettingRepository'
import { InMemoryKudoRepository } from '@/lib/core/kudos/testing/InMemoryKudoRepository'
import { allowAllKudos } from '@/lib/core/kudos/testing/fakes'
import { GiveKudo } from '@/lib/core/kudos/use-cases/GiveKudo'
import { ListKudos } from '@/lib/core/kudos/use-cases/ListKudos'
import { ToggleReaction } from '@/lib/core/kudos/use-cases/ToggleReaction'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { IdentityProvider } from '@/lib/core/shared/identity'
import { err, ok } from '@/lib/core/shared/result'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { member, nobodySignedIn, signedInAs, testUserId } from '@/lib/core/shared/testing/identity'
import { InMemoryUserRepository } from '@/lib/core/user/testing/InMemoryUserRepository'
import { handleGiveKudo, handleListKudos, handleToggleReaction } from './kudos'

const sender = member('u-sender')
const receiverId = testUserId('u-receiver')
const clock = new FixedClock(new Date('2026-12-14T15:00:00Z'))

const giveKudo = (identity: IdentityProvider = signedInAs(sender)) => {
  const kudos = new InMemoryKudoRepository()
  const users = new InMemoryUserRepository().add(sender.id).add(receiverId)
  const useCase = new GiveKudo(identity, allowAllKudos, users, kudos, new InMemoryAllowanceSettingRepository(100), clock, {
    timeZone: 'America/New_York',
  }, new InMemoryAuditLog())
  return { useCase, kudos }
}

const valid = { receiverId: 'u-receiver', points: 10, message: 'Thank you!', category: 'great_teamwork' }

describe('giveKudo action', () => {
  it('returns the created kudo as plain data', async () => {
    const { useCase } = giveKudo()

    const result = await handleGiveKudo(useCase, valid)

    expect(result).toEqual({
      ok: true,
      data: {
        id: 'k-1',
        senderId: 'u-sender',
        receiverId: 'u-receiver',
        points: 10,
        message: 'Thank you!',
        category: 'great_teamwork',
        createdAt: '2026-12-14T15:00:00.000Z',
      },
    })
  })

  it.each([
    ['points above 50', { points: 999 }, 'Validation', 'points'],
    ['60 points (the modal would block it)', { points: 60 }, 'Validation', 'points'],
    ['points below 5', { points: 1 }, 'Validation', 'points'],
    ['a message over 280 characters', { message: 'x'.repeat(281) }, 'Validation', 'message'],
    ['an unknown category', { category: 'whatever' }, 'Validation', 'category'],
    ['a kudo to oneself', { receiverId: 'u-sender' }, 'SelfKudo', undefined],
    ['an unknown receiver', { receiverId: 'u-nobody' }, 'NotFound', undefined],
  ])('rejects %s in the use-case', async (_label, change, tag, field) => {
    const { useCase, kudos } = giveKudo()

    const result = await handleGiveKudo(useCase, { ...valid, ...change })

    expect(result.ok === false && result.error.tag).toBe(tag)
    expect(result.ok === false && result.error.field).toBe(field)
    expect(kudos.kudos).toHaveLength(0)
  })

  it.each([
    ['a sender in the input', { senderId: 'u-receiver' }, 'senderId'],
    ['points as text', { points: '10' }, 'points'],
    ['a missing message', { message: undefined }, 'message'],
  ])('rejects %s in the schema', async (_label, change, field) => {
    const { useCase, kudos } = giveKudo()

    const result = await handleGiveKudo(useCase, { ...valid, ...change })

    expect(result.ok === false && result.error.tag).toBe('Validation')
    expect(result.ok === false && result.error.field).toBe(field)
    expect(kudos.kudos).toHaveLength(0)
  })

  it('rejects an empty receiver id before reaching the use-case', async () => {
    const { useCase } = giveKudo()

    const result = await handleGiveKudo(useCase, { ...valid, receiverId: '' })

    expect(result).toEqual({ ok: false, error: { tag: 'Validation', message: 'Choose who receives the kudo', field: 'receiverId' } })
  })

  it('maps a missing session to Unauthorized', async () => {
    const { useCase } = giveKudo(nobodySignedIn)

    const result = await handleGiveKudo(useCase, valid)

    expect(result.ok === false && result.error.tag).toBe('Unauthorized')
  })

  it('never shows an infrastructure message to the user', async () => {
    const result = await handleGiveKudo({ execute: async () => err(new InfrastructureError('SQLITE_BUSY at /secret/path.db')) }, valid)

    expect(result).toEqual({ ok: false, error: { tag: 'Infrastructure', message: 'Something went wrong. Please try again.' } })
  })
})

describe('listKudos action', () => {
  it('passes the decoded cursor and returns the next one encoded', async () => {
    const calls: unknown[] = []
    const createdAt = new Date('2026-12-03T15:00:00Z')
    const kudoId = 'k-7' as never
    const useCase = {
      execute: async (input: unknown) => {
        calls.push(input)
        return ok({ items: [], nextCursor: { createdAt, id: kudoId } })
      },
    }

    const result = await handleListKudos(useCase as Pick<ListKudos, 'execute'>, { category: 'made_work_fun', limit: 10, cursor: '1796310000000_k-9' })

    expect(calls).toEqual([{ category: 'made_work_fun', limit: 10, before: { createdAt: new Date(1796310000000), id: 'k-9' } }])
    expect(result).toEqual({ ok: true, data: { items: [], nextCursor: `${createdAt.getTime()}_k-7` } })
  })

  it.each(['garbage', '_k-1', 'abc_k-1', '123_'])('rejects the malformed cursor %s', async (cursor) => {
    const result = await handleListKudos(new ListKudos(signedInAs(sender), allowAllKudos, new InMemoryKudoRepository()), { cursor })

    expect(result).toEqual({ ok: false, error: { tag: 'Validation', message: 'Invalid page cursor', field: 'cursor' } })
  })

  it('rejects a page size above 50 in the use-case', async () => {
    const result = await handleListKudos(new ListKudos(signedInAs(sender), allowAllKudos, new InMemoryKudoRepository()), { limit: 500 })

    expect(result.ok === false && result.error.field).toBe('limit')
  })

  it('lists only the caller’s own received or given kudos; a person id in the input is refused', async () => {
    const repository = new InMemoryKudoRepository()
    const useCase = new ListKudos(signedInAs(sender), allowAllKudos, repository)

    await handleListKudos(useCase, { mine: 'received' })
    const someoneElse = await handleListKudos(useCase, { mine: 'given', senderId: 'u-other' })
    const unknown = await handleListKudos(useCase, { mine: 'all' })

    expect(repository.listCalls).toEqual([{ viewerId: sender.id, receiverId: sender.id, limit: 20 }])
    expect(someoneElse).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'senderId' } })
    expect(unknown).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'mine' } })
  })

  it('works with no input', async () => {
    const result = await handleListKudos(new ListKudos(signedInAs(sender), allowAllKudos, new InMemoryKudoRepository()), undefined)

    expect(result).toEqual({ ok: true, data: { items: [], nextCursor: null } })
  })
})

describe('toggleReaction action', () => {
  const useCase = new ToggleReaction(signedInAs(sender), allowAllKudos, { toggle: async () => ok({ active: true }) }, clock, new InMemoryAuditLog())

  it('returns the new state of the reaction', async () => {
    expect(await handleToggleReaction(useCase, { kudoId: 'k-1', reaction: 'rocket' })).toEqual({
      ok: true,
      data: { kudoId: 'k-1', reaction: 'rocket', active: true },
    })
  })

  it('rejects a reaction outside the three and an empty kudo id', async () => {
    const badReaction = await handleToggleReaction(useCase, { kudoId: 'k-1', reaction: '💩' })
    const badKudo = await handleToggleReaction(useCase, { kudoId: '', reaction: 'clap' })

    expect(badReaction.ok === false && badReaction.error.field).toBe('reaction')
    expect(badKudo.ok === false && badKudo.error.field).toBe('kudoId')
  })
})

describe('wall helpers', () => {
  it('reads ?category= only when it is one of the domain categories; anything else means All', async () => {
    const { wallCategory } = await import('./kudos')

    expect(wallCategory('made_work_fun')).toBe('made_work_fun')
    expect(wallCategory('nope')).toBeUndefined()
    expect(wallCategory(['made_work_fun', 'saved_the_day'])).toBeUndefined()
    expect(wallCategory(undefined)).toBeUndefined()
  })

  it('lists recipients as plain data', async () => {
    const { handleListKudoRecipients } = await import('./kudos')
    const { ListKudoRecipients } = await import('@/lib/core/kudos/use-cases/ListKudoRecipients')
    const users = new InMemoryUserRepository().add(sender.id, 'Sender').add(receiverId, 'Receiver')

    expect(await handleListKudoRecipients(new ListKudoRecipients(signedInAs(sender), allowAllKudos, users))).toEqual({
      ok: true,
      data: [{ id: 'u-receiver', name: 'Receiver', avatarUrl: null }],
    })
  })
})
