import { describe, expect, it } from 'vitest'
import { availablePoints } from './points'
import { ADMIN_NOTE_MAX_LENGTH, RedemptionStatus } from './redemption'
import { canDecide, checkReservation, type RewardSnapshot, stockAfterRejection, stockAfterReserve, validateAdminNote } from './rules'

const reward = (over: Partial<RewardSnapshot> = {}): RewardSnapshot => ({ cost: 100, active: true, deleted: false, stock: null, ...over })
// available = 300 − 50 − 100 = 150
const totals = { received: 300, reserved: 50, spent: 100 }

describe('availablePoints', () => {
  it('is received − reserved − spent', () => {
    expect(availablePoints(totals)).toBe(150)
    expect(availablePoints({ received: 10, reserved: 0, spent: 0 })).toBe(10)
    expect(availablePoints({ received: 10, reserved: 4, spent: 0 })).toBe(6)
    expect(availablePoints({ received: 10, reserved: 0, spent: 3 })).toBe(7)
  })
})

describe('checkReservation', () => {
  it('allows an active, unlimited reward whose cost fits in available', () => {
    expect(checkReservation(reward(), totals)).toBeNull()
  })

  it('allows a cost exactly equal to available (available ends at 0, never below)', () => {
    expect(checkReservation(reward({ cost: 150 }), totals)).toBeNull()
  })

  it('refuses a cost one point above available, and says what is available', () => {
    expect(checkReservation(reward({ cost: 151 }), totals)).toEqual({ reason: 'insufficientBalance', available: 150 })
  })

  it('counts reserved and spent points against the balance', () => {
    expect(checkReservation(reward({ cost: 300 }), { received: 300, reserved: 0, spent: 0 })).toBeNull()
    expect(checkReservation(reward({ cost: 300 }), { received: 300, reserved: 1, spent: 0 })).toEqual({ reason: 'insufficientBalance', available: 299 })
    expect(checkReservation(reward({ cost: 300 }), { received: 300, reserved: 0, spent: 1 })).toEqual({ reason: 'insufficientBalance', available: 299 })
  })

  it('treats a missing reward as not found', () => {
    expect(checkReservation(null, totals)).toEqual({ reason: 'rewardNotFound' })
  })

  it('treats a soft-deleted reward as not found, even if it is still active', () => {
    expect(checkReservation(reward({ deleted: true }), totals)).toEqual({ reason: 'rewardNotFound' })
  })

  it('refuses an inactive reward', () => {
    expect(checkReservation(reward({ active: false }), totals)).toEqual({ reason: 'rewardInactive' })
  })

  it('refuses a stocked reward with no units left', () => {
    expect(checkReservation(reward({ stock: 0 }), totals)).toEqual({ reason: 'outOfStock' })
  })

  it('allows the last unit of a stocked reward', () => {
    expect(checkReservation(reward({ stock: 1 }), totals)).toBeNull()
  })

  it('checks existence before activity, activity before stock, and stock before balance', () => {
    const poor = { received: 0, reserved: 0, spent: 0 }
    expect(checkReservation(reward({ deleted: true, active: false, stock: 0 }), poor)).toEqual({ reason: 'rewardNotFound' })
    expect(checkReservation(reward({ active: false, stock: 0 }), poor)).toEqual({ reason: 'rewardInactive' })
    expect(checkReservation(reward({ stock: 0 }), poor)).toEqual({ reason: 'outOfStock' })
  })
})

describe('stock movements', () => {
  it('a reservation takes one unit of a stocked reward and leaves unlimited alone', () => {
    expect(stockAfterReserve(3)).toBe(2)
    expect(stockAfterReserve(1)).toBe(0)
    expect(stockAfterReserve(null)).toBeNull()
  })

  it('a rejection gives the unit back and leaves unlimited alone', () => {
    expect(stockAfterRejection(0)).toBe(1)
    expect(stockAfterRejection(2)).toBe(3)
    expect(stockAfterRejection(null)).toBeNull()
  })
})

describe('canDecide', () => {
  it.each([
    [RedemptionStatus.Pending, true],
    [RedemptionStatus.Approved, false],
    [RedemptionStatus.Rejected, false],
  ])('%s → %s', (status, expected) => {
    expect(canDecide(status)).toBe(expected)
  })
})

describe('validateAdminNote', () => {
  it('treats a missing, null or blank note as no note', () => {
    expect(validateAdminNote(undefined)).toEqual({ ok: true, value: null })
    expect(validateAdminNote(null)).toEqual({ ok: true, value: null })
    expect(validateAdminNote('   ')).toEqual({ ok: true, value: null })
  })

  it('trims the note', () => {
    expect(validateAdminNote('  Enjoy it!  ')).toEqual({ ok: true, value: 'Enjoy it!' })
  })

  it('accepts exactly the maximum length, counting an emoji once', () => {
    const note = '🎉'.repeat(ADMIN_NOTE_MAX_LENGTH)
    expect(validateAdminNote(note)).toEqual({ ok: true, value: note })
  })

  it('refuses one character over the maximum, naming the field', () => {
    const result = validateAdminNote('a'.repeat(ADMIN_NOTE_MAX_LENGTH + 1))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error._tag).toBe('Validation')
      expect(result.error.field).toBe('note')
      expect(result.error.message).toBe(`The note must be at most ${ADMIN_NOTE_MAX_LENGTH} characters`)
    }
  })
})
