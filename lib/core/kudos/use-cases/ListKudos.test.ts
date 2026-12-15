import { describe, expect, it } from 'vitest'
import { member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { KudoId } from '../../shared/ids'
import { InMemoryKudoRepository } from '../testing/InMemoryKudoRepository'
import { allowAllKudos, denyAllKudos } from '../testing/fakes'
import { KUDO_PAGE_SIZE_DEFAULT, KUDO_PAGE_SIZE_MAX, ListKudos } from './ListKudos'

const viewer = member('u-viewer')

const setup = (identity = signedInAs(viewer), policy = allowAllKudos) => {
  const kudos = new InMemoryKudoRepository()
  return { useCase: new ListKudos(identity, policy, kudos), kudos }
}

describe('ListKudos', () => {
  it('asks the repository for the viewer, the default page size and no filter', async () => {
    const { useCase, kudos } = setup()

    const result = await useCase.execute()

    expect(result).toEqual({ ok: true, value: { items: [], nextCursor: null } })
    expect(kudos.listCalls).toEqual([{ viewerId: viewer.id, limit: KUDO_PAGE_SIZE_DEFAULT }])
  })

  it('passes the category filter, page size and cursor', async () => {
    const { useCase, kudos } = setup()
    const id = KudoId('k-9')
    if (!id.ok) throw new Error('bad id')
    const before = { createdAt: new Date('2026-12-10T00:00:00Z'), id: id.value }

    await useCase.execute({ category: 'made_work_fun', limit: KUDO_PAGE_SIZE_MAX, before })

    expect(kudos.listCalls).toEqual([{ viewerId: viewer.id, category: 'made_work_fun', limit: 50, before }])
  })

  it.each([
    ['received', { receiverId: viewer.id }],
    ['given', { senderId: viewer.id }],
  ] as const)('mine: %s asks only for the caller’s own kudos on that side', async (mine, filter) => {
    const { useCase, kudos } = setup()

    await useCase.execute({ mine, category: 'made_work_fun' })

    expect(kudos.listCalls).toEqual([{ viewerId: viewer.id, ...filter, category: 'made_work_fun', limit: KUDO_PAGE_SIZE_DEFAULT }])
  })

  it.each([
    ['mine', { mine: 'everyone' }],
    ['mine', { mine: '' }],
    ['category', { category: 'nope' }],
    ['limit', { limit: 0 }],
    ['limit', { limit: 51 }],
    ['limit', { limit: 2.5 }],
  ])('returns Validation naming %s and does not query', async (field, input) => {
    const { useCase, kudos } = setup()

    const result = await useCase.execute(input)

    expect(result.ok === false && result.error._tag === 'Validation' && result.error.field).toBe(field)
    if (field === 'mine') expect(result.ok === false && result.error.message).toBe('Choose received or given')
    expect(kudos.listCalls).toHaveLength(0)
  })

  it('returns Unauthorized without a caller or when the policy denies, and does not query', async () => {
    const anonymous = setup(nobodySignedIn)
    const denied = setup(signedInAs(viewer), denyAllKudos)

    const a = await anonymous.useCase.execute()
    const d = await denied.useCase.execute()

    expect(a.ok === false && a.error._tag).toBe('Unauthorized')
    expect(d.ok === false && d.error._tag).toBe('Unauthorized')
    expect(anonymous.kudos.listCalls.length + denied.kudos.listCalls.length).toBe(0)
  })
})
