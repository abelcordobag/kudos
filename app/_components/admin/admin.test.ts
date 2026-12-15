import { describe, expect, it } from 'vitest'
import type { ManagedRewardDto } from '@/app/_server/rewards'
import { adminMessageFor, allowanceDraft, EMPTY_REWARD_FORM, rewardFormOf, rewardInputOf, stockLabel, typeLabel, withActive } from './admin'

const hoodie: ManagedRewardDto = {
  id: 'r-hoodie',
  name: 'Team hoodie',
  description: 'Warm',
  cost: 300,
  type: 'merch',
  stock: 10,
  label: 'Example – values set by the company',
  active: true,
}

describe('adminMessageFor', () => {
  it('keeps the server validation message and its field', () => {
    expect(adminMessageFor({ tag: 'Validation', message: 'Cost must be a whole number from 1 to 100000', field: 'cost' })).toEqual({
      text: 'Cost must be a whole number from 1 to 100000',
      field: 'cost',
    })
    expect(adminMessageFor({ tag: 'Validation', message: 'Invalid input' })).toEqual({ text: 'Invalid input' })
  })

  it.each([
    [{ tag: 'Conflict', message: 'That request was already decided; it can no longer be approved' }, 'That request was already decided; it can no longer be approved. The list has been refreshed.'],
    [{ tag: 'NotFound', message: 'x' }, 'That is no longer there. The list has been refreshed.'],
    [{ tag: 'Infrastructure', message: 'Something went wrong. Please try again.' }, 'Something went wrong. Please try again.'],
  ])('%o', (error, text) => {
    expect(adminMessageFor(error)).toEqual({ text })
  })

  it('offers to sign in again when refused', () => {
    expect(adminMessageFor({ tag: 'Unauthorized', message: 'Only an admin can manage rewards' })).toEqual({
      text: 'Only an admin can do this, or your session has ended.',
      signIn: true,
    })
  })
})

describe('allowanceDraft', () => {
  it.each([
    ['100', { kind: 'unchanged' }],
    [' 100 ', { kind: 'unchanged' }],
    ['120', { kind: 'changed', from: 100, to: 120 }],
    ['0', { kind: 'changed', from: 100, to: 0 }],
    ['5000', { kind: 'changed', from: 100, to: 5000 }],
    ['', { kind: 'invalid', text: 'Enter a whole number from 0 to 1000.' }],
    ['  ', { kind: 'invalid', text: 'Enter a whole number from 0 to 1000.' }],
    ['12.5', { kind: 'invalid', text: 'Enter a whole number from 0 to 1000.' }],
    ['abc', { kind: 'invalid', text: 'Enter a whole number from 0 to 1000.' }],
  ] as const)('%j against 100', (draft, expected) => {
    expect(allowanceDraft(100, draft)).toEqual(expected)
  })
})

describe('reward form', () => {
  it('starts empty: merch, unlimited, active', () => {
    expect(EMPTY_REWARD_FORM).toEqual({ name: '', description: '', type: 'merch', cost: '', stock: '', active: true })
  })

  it('fills from a reward and sends back the same values', () => {
    const form = rewardFormOf(hoodie)
    expect(form).toEqual({ name: 'Team hoodie', description: 'Warm', type: 'merch', cost: '300', stock: '10', active: true })
    expect(rewardInputOf(form)).toEqual({ name: 'Team hoodie', description: 'Warm', type: 'merch', cost: 300, stock: 10, active: true })
  })

  it('treats an empty stock as unlimited and an empty cost as 0, for the server to refuse', () => {
    expect(rewardFormOf({ ...hoodie, stock: null }).stock).toBe('')
    expect(rewardInputOf({ ...EMPTY_REWARD_FORM, cost: ' ', stock: '' })).toMatchObject({ cost: 0, stock: null })
    expect(rewardInputOf({ ...EMPTY_REWARD_FORM, cost: '-5', stock: '-1' })).toMatchObject({ cost: -5, stock: -1 })
  })

  it('never sends the id, label or anything but the six fields', () => {
    expect(Object.keys(withActive(hoodie, false)).sort()).toEqual(['active', 'cost', 'description', 'name', 'stock', 'type'])
    expect(withActive(hoodie, false).active).toBe(false)
    expect(withActive({ ...hoodie, active: false }, true).active).toBe(true)
  })

  it('labels types and stock like the design', () => {
    expect([typeLabel('day_off'), typeLabel('gift_card')]).toEqual(['Day off', 'Gift card'])
    expect([stockLabel(null), stockLabel(0), stockLabel(25)]).toEqual(['∞', '0', '25'])
  })
})
