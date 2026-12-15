import { describe, expect, it } from 'vitest'
import type { RedemptionAction } from '@/lib/core/redemption/ports/RedemptionPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleRedemptionPolicy } from './RoleRedemptionPolicy'

const policy = new RoleRedemptionPolicy()
const ACTIONS: readonly RedemptionAction[] = ['readOwnPoints', 'requestRedemption', 'listOwnRedemptions', 'listPendingRedemptions', 'decideRedemption']

describe('RoleRedemptionPolicy', () => {
  it.each([
    ['readOwnPoints', 'admin', true],
    ['readOwnPoints', 'member', true],
    ['requestRedemption', 'admin', true],
    ['requestRedemption', 'member', true],
    ['listOwnRedemptions', 'admin', true],
    ['listOwnRedemptions', 'member', true],
    ['listPendingRedemptions', 'admin', true],
    ['listPendingRedemptions', 'member', false],
    ['decideRedemption', 'admin', true],
    ['decideRedemption', 'member', false],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    expect(policy.can(role === 'admin' ? admin() : member(), action)).toBe(expected)
  })

  it('denies a role it does not list, for every action (a role added later gets nothing by default)', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    for (const action of ACTIONS) expect(policy.can(auditor, action)).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'approve' as RedemptionAction)).toBe(false)
  })

  it('covers every role in the Role enum', () => {
    expect(Object.values(Role).sort()).toEqual(['admin', 'member'])
  })
})
