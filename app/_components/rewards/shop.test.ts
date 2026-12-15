import { describe, expect, it } from 'vitest'
import type { RewardDto } from '@/app/_server/welcome'
import { REWARD_TYPES } from '@/lib/core/rewards/domain/reward'
import { cardState, redeemMessageFor, rewardsOfType, SHOP_FILTERS, shopHref, stockText, xpLeftAfter } from './shop'

const reward = (id: string, type: RewardDto['type'], cost = 100, stock: number | null = null): RewardDto => ({
  id,
  name: id,
  description: '',
  cost,
  type,
  stock,
  label: 'Example – values set by the company',
})

describe('cardState', () => {
  it.each([
    ['affordable, unlimited', 100, null, 240, { kind: 'redeem' }],
    ['exactly the balance', 240, null, 240, { kind: 'redeem' }],
    ['one point short', 241, null, 240, { kind: 'needMore', missing: 1 }],
    ['far too expensive', 500, null, 240, { kind: 'needMore', missing: 260 }],
    ['affordable with stock left', 100, 1, 240, { kind: 'redeem' }],
    ['out of stock even when affordable', 100, 0, 240, { kind: 'outOfStock' }],
    ['out of stock wins over too expensive', 500, 0, 240, { kind: 'outOfStock' }],
    ['balance unknown', 100, 3, null, { kind: 'unknownBalance' }],
    ['nothing available', 1, null, 0, { kind: 'needMore', missing: 1 }],
  ] as const)('%s', (_name, cost, stock, available, expected) => {
    expect(cardState({ cost, stock }, available)).toEqual(expected)
  })
})

describe('rewardsOfType', () => {
  const all = [reward('a', 'merch'), reward('b', 'cash'), reward('c', 'merch')]

  it('keeps every reward without a filter', () => {
    expect(rewardsOfType(all, undefined)).toBe(all)
  })

  it('keeps only the chosen type, in order', () => {
    expect(rewardsOfType(all, 'merch').map((r) => r.id)).toEqual(['a', 'c'])
    expect(rewardsOfType(all, 'gift_card')).toEqual([])
  })
})

describe('chips', () => {
  it('offers one chip per reward type', () => {
    expect(SHOP_FILTERS.map((f) => f.type).sort()).toEqual([...REWARD_TYPES].sort())
  })

  it('keeps the filter in the URL', () => {
    expect(shopHref(undefined)).toBe('/rewards')
    expect(shopHref('day_off')).toBe('/rewards?type=day_off')
  })
})

describe('stockText and xpLeftAfter', () => {
  it('words the stock', () => {
    expect([stockText(null), stockText(0), stockText(1), stockText(25)]).toEqual(['Unlimited', 'Out of stock', '1 left', '25 left'])
  })

  it('subtracts the cost from what is available', () => {
    expect(xpLeftAfter(240, 150)).toBe(90)
    expect(xpLeftAfter(150, 150)).toBe(0)
  })
})

describe('redeemMessageFor', () => {
  it.each([
    [{ tag: 'InsufficientBalance', message: 'You have 90 points available' }, 'Not enough XP for this request: your balance changed. Nothing was put on hold.'],
    [{ tag: 'Conflict', message: 'That reward is out of stock' }, 'That reward is out of stock. Nothing was put on hold.'],
    [{ tag: 'NotFound', message: 'That reward does not exist' }, 'That reward is no longer in the catalog. Nothing was put on hold.'],
    [{ tag: 'Validation', message: 'Choose a reward' }, 'Choose a reward'],
    [{ tag: 'Infrastructure', message: 'Something went wrong. Please try again.' }, 'Something went wrong. Please try again.'],
  ])('%o', (error, text) => {
    expect(redeemMessageFor(error)).toEqual({ text })
  })

  it('sends an ended session to sign in', () => {
    expect(redeemMessageFor({ tag: 'Unauthorized', message: 'x' })).toEqual({ text: 'Your session has ended.', signIn: true })
  })
})
