import { describe, expect, it } from 'vitest'
import { KudoId, RecapId, RedemptionId, RewardId, UserId } from './ids'

const constructors = [
  ['UserId', UserId],
  ['KudoId', KudoId],
  ['RewardId', RewardId],
  ['RedemptionId', RedemptionId],
  ['RecapId', RecapId],
] as const

describe.each(constructors)('%s', (name, make) => {
  it('brands a non-empty value without changing it', () => {
    const result = make('abc-123')

    expect(result).toEqual({ ok: true, value: 'abc-123' })
  })

  it.each([
    ['empty string', ''],
    ['blank string', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s with a Validation error naming the id', (_label, raw) => {
    const result = make(raw)

    if (result.ok) throw new Error('expected err')
    expect(result.error._tag).toBe('Validation')
    expect(result.error.field).toBe(name)
  })
})

describe('branded ids at the type level', () => {
  it('cannot be built from a plain string or from another id type', () => {
    const user = UserId('u1')
    if (!user.ok) throw new Error('expected ok')

    // @ts-expect-error a raw string is not a UserId: use the constructor
    const fromRaw: UserId = 'u1'
    // @ts-expect-error a UserId is not a KudoId
    const fromOther: KudoId = user.value

    expect([fromRaw, fromOther]).toEqual(['u1', 'u1'])
  })
})
