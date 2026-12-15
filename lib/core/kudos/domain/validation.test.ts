import { describe, expect, it } from 'vitest'
import { MONTHLY_ALLOWANCE_MAX, remainingAllowance, validateMonthlyAllowance } from '../../allowance/domain/allowance'
import { KUDO_CATEGORIES } from './kudo'
import { validateKudoFields } from './validation'

const valid = { points: 10, message: 'Thanks!', category: 'great_teamwork' }

describe('validateKudoFields', () => {
  it('accepts the limits of every field and keeps the message as written', () => {
    expect(validateKudoFields({ ...valid, points: 5 }).ok).toBe(true)
    expect(validateKudoFields({ ...valid, points: 50 }).ok).toBe(true)
    expect(validateKudoFields({ ...valid, message: 'x'.repeat(280) }).ok).toBe(true)
    for (const category of KUDO_CATEGORIES) expect(validateKudoFields({ ...valid, category }).ok).toBe(true)
    expect(validateKudoFields({ ...valid, message: '  <b>hi</b>  ' })).toEqual({ ok: true, value: { ...valid, message: '  <b>hi</b>  ' } })
  })

  it('counts an emoji as one character, like the database', () => {
    expect(validateKudoFields({ ...valid, message: '🚀'.repeat(280) }).ok).toBe(true)
    expect(validateKudoFields({ ...valid, message: '🚀'.repeat(281) }).ok).toBe(false)
  })

  it.each([
    ['points below 5', { points: 4 }, 'points'],
    ['points above 50', { points: 51 }, 'points'],
    ['fractional points', { points: 10.5 }, 'points'],
    ['NaN points', { points: Number.NaN }, 'points'],
    ['an empty message', { message: '' }, 'message'],
    ['a blank message', { message: '   ' }, 'message'],
    ['a message over 280 characters', { message: 'x'.repeat(281) }, 'message'],
    ['an unknown category', { category: 'best_friend' }, 'category'],
    ['a category label instead of its value', { category: 'Great teamwork' }, 'category'],
  ])('rejects %s with a Validation error naming the field', (_label, change, field) => {
    const result = validateKudoFields({ ...valid, ...change })

    expect(result.ok === false && result.error._tag).toBe('Validation')
    expect(result.ok === false && result.error.field).toBe(field)
  })
})

describe('monthly allowance rules', () => {
  it.each([0, 1, 100, MONTHLY_ALLOWANCE_MAX])('accepts %d', (value) => {
    expect(validateMonthlyAllowance(value)).toEqual({ ok: true, value })
  })

  it.each([-1, 1001, 12.5, Number.NaN])('rejects %d with a Validation error', (value) => {
    const result = validateMonthlyAllowance(value)

    expect(result.ok === false && result.error._tag).toBe('Validation')
    expect(result.ok === false && result.error.field).toBe('monthlyAllowance')
  })

  it('computes what is left and never goes below zero', () => {
    expect(remainingAllowance(100, 30)).toBe(70)
    expect(remainingAllowance(100, 100)).toBe(0)
    expect(remainingAllowance(50, 80)).toBe(0)
  })
})
