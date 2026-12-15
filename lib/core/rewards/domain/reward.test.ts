import { describe, expect, it } from 'vitest'
import {
  isRewardType,
  REWARD_COST_MAX,
  REWARD_DESCRIPTION_MAX_LENGTH,
  REWARD_NAME_MAX_LENGTH,
  REWARD_STOCK_MAX,
  type RewardFieldsInput,
  validateRewardFields,
} from './reward'

const valid: RewardFieldsInput = { name: 'Team hoodie', description: 'Warm', cost: 300, type: 'merch', stock: 10, active: true }

const fieldOf = (input: RewardFieldsInput) => {
  const result = validateRewardFields(input)
  return result.ok ? 'ok' : `${result.error._tag}:${result.error.field}`
}

describe('validateRewardFields', () => {
  it('returns exactly the six whitelisted fields', () => {
    expect(validateRewardFields(valid)).toEqual({ ok: true, value: valid })
  })

  it('ignores any other field in the input', () => {
    const sneaky = { ...valid, id: 'r-x', label: 'Free!', deletedAt: null, createdAt: 0 } as RewardFieldsInput

    const result = validateRewardFields(sneaky)

    expect(result.ok && Object.keys(result.value).sort()).toEqual(['active', 'cost', 'description', 'name', 'stock', 'type'])
  })

  it('trims the name and description', () => {
    const result = validateRewardFields({ ...valid, name: '  Mug  ', description: '  Hot  ' })
    expect(result.ok && [result.value.name, result.value.description]).toEqual(['Mug', 'Hot'])
  })

  it('keeps active false and unlimited stock', () => {
    const result = validateRewardFields({ ...valid, active: false, stock: null })
    expect(result.ok && [result.value.active, result.value.stock]).toEqual([false, null])
  })

  it.each([
    ['empty name', { name: '' }, 'Validation:name'],
    ['blank name', { name: '   ' }, 'Validation:name'],
    ['name at the maximum', { name: 'n'.repeat(REWARD_NAME_MAX_LENGTH) }, 'ok'],
    ['name over the maximum', { name: 'n'.repeat(REWARD_NAME_MAX_LENGTH + 1) }, 'Validation:name'],
    ['empty description', { description: '' }, 'ok'],
    ['description at the maximum', { description: 'd'.repeat(REWARD_DESCRIPTION_MAX_LENGTH) }, 'ok'],
    ['description over the maximum', { description: 'd'.repeat(REWARD_DESCRIPTION_MAX_LENGTH + 1) }, 'Validation:description'],
    ['cost 1', { cost: 1 }, 'ok'],
    ['cost 0', { cost: 0 }, 'Validation:cost'],
    ['negative cost', { cost: -5 }, 'Validation:cost'],
    ['fractional cost', { cost: 1.5 }, 'Validation:cost'],
    ['cost at the maximum', { cost: REWARD_COST_MAX }, 'ok'],
    ['cost over the maximum', { cost: REWARD_COST_MAX + 1 }, 'Validation:cost'],
    ['cost NaN', { cost: Number.NaN }, 'Validation:cost'],
    ['unknown type', { type: 'car' }, 'Validation:type'],
    ['day off', { type: 'day_off' }, 'ok'],
    ['gift card', { type: 'gift_card' }, 'ok'],
    ['cash', { type: 'cash' }, 'ok'],
    ['stock 0', { stock: 0 }, 'ok'],
    ['negative stock', { stock: -1 }, 'Validation:stock'],
    ['fractional stock', { stock: 2.5 }, 'Validation:stock'],
    ['stock at the maximum', { stock: REWARD_STOCK_MAX }, 'ok'],
    ['stock over the maximum', { stock: REWARD_STOCK_MAX + 1 }, 'Validation:stock'],
  ] as const)('%s → %s', (_name, change, expected) => {
    expect(fieldOf({ ...valid, ...change })).toBe(expected)
  })

  it('words each refusal for the person who typed it', () => {
    const message = (change: Partial<RewardFieldsInput>) => {
      const result = validateRewardFields({ ...valid, ...change })
      return result.ok ? null : result.error.message
    }
    expect(message({ name: '' })).toBe('Name is required')
    expect(message({ name: 'n'.repeat(REWARD_NAME_MAX_LENGTH + 1) })).toBe(`Name must be at most ${REWARD_NAME_MAX_LENGTH} characters`)
    expect(message({ description: 'd'.repeat(REWARD_DESCRIPTION_MAX_LENGTH + 1) })).toBe(
      `Description must be at most ${REWARD_DESCRIPTION_MAX_LENGTH} characters`,
    )
    expect(message({ cost: 0 })).toBe(`Cost must be a whole number from 1 to ${REWARD_COST_MAX}`)
    expect(message({ type: 'car' })).toBe('Choose merch, day off, gift card or cash')
    expect(message({ stock: -1 })).toBe(`Stock must be empty (unlimited) or a whole number from 0 to ${REWARD_STOCK_MAX}`)
  })
})

describe('isRewardType', () => {
  it('accepts the four types and nothing else', () => {
    expect(['merch', 'day_off', 'gift_card', 'cash'].every(isRewardType)).toBe(true)
    expect(isRewardType('Merch')).toBe(false)
    expect(isRewardType('')).toBe(false)
  })
})
