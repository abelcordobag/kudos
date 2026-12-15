import { describe, expect, it } from 'vitest'
import type { RedemptionAction } from '@/lib/core/redemption/ports/RedemptionPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleRedemptionPolicy } from './RoleRedemptionPolicy'

const policy = new RoleRedemptionPolicy()

describe('RoleRedemptionPolicy', () => {
  it.each([
    ['readOwnPoints', 'admin', true],
    ['readOwnPoints', 'member', true],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    expect(policy.can(role === 'admin' ? admin() : member(), action)).toBe(expected)
  })

  it('denies a role it does not list (a role added later gets nothing by default)', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    expect(policy.can(auditor, 'readOwnPoints')).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'approve' as RedemptionAction)).toBe(false)
  })

  it('covers every role in the Role enum', () => {
    expect(Object.values(Role).sort()).toEqual(['admin', 'member'])
  })
})
