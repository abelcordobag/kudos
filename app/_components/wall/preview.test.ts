import { describe, expect, it } from 'vitest'
import { monthName } from './format'
import { kudoPreview } from './kudoForm'

const people = [
  { id: 'u-noah', name: 'Noah Patel' },
  { id: 'u-mia', name: 'Mia Chen' },
]

describe('kudoPreview', () => {
  it('names the receiver by first name and says what the giver keeps', () => {
    expect(kudoPreview({ receiverId: 'u-noah', points: 20 }, people, 40)).toEqual({ points: 20, firstName: 'Noah', keeps: 20, overAllowance: false })
  })

  it('follows the form: other receiver, other amount', () => {
    expect(kudoPreview({ receiverId: 'u-mia', points: 35 }, people, 40)).toEqual({ points: 35, firstName: 'Mia', keeps: 5, overAllowance: false })
  })

  it('has no name before a receiver is chosen', () => {
    expect(kudoPreview({ receiverId: '', points: 10 }, people, 100)?.firstName).toBeNull()
  })

  it('giving exactly what is left keeps 0 and is not over', () => {
    expect(kudoPreview({ receiverId: 'u-noah', points: 40 }, people, 40)).toMatchObject({ keeps: 0, overAllowance: false })
  })

  it('flags an amount above what is left, without a negative number', () => {
    expect(kudoPreview({ receiverId: 'u-noah', points: 50 }, people, 40)).toMatchObject({ keeps: 0, overAllowance: true })
  })

  it('leaves "keeps" out when the allowance is unknown', () => {
    expect(kudoPreview({ receiverId: 'u-noah', points: 10 }, people, null)).toEqual({ points: 10, firstName: 'Noah', keeps: null, overAllowance: false })
  })

  it.each([Number.NaN, 4, 51, 12.5])('shows nothing for points the form rejects (%s)', (points) => {
    expect(kudoPreview({ receiverId: 'u-noah', points }, people, 100)).toBeNull()
  })
})

describe('monthName', () => {
  it.each([
    ['2026-12', 'December'],
    ['2027-01', 'January'],
    ['nonsense', 'nonsense'],
  ])('%s → %s', (key, name) => {
    expect(monthName(key)).toBe(name)
  })
})
