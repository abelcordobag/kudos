import { describe, expect, it } from 'vitest'
import type { RewardAction } from '@/lib/core/rewards/ports/RewardPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleRewardPolicy } from './RoleRewardPolicy'

const policy = new RoleRewardPolicy()

describe('RoleRewardPolicy', () => {
  it.each([
    ['manageRewards', 'admin', true],
    ['manageRewards', 'member', false],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    expect(policy.can(role === 'admin' ? admin() : member(), action)).toBe(expected)
  })

  it('denies a role it does not list (a role added later gets nothing by default)', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    expect(policy.can(auditor, 'manageRewards')).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'deleteEverything' as RewardAction)).toBe(false)
  })

  it('covers every role in the Role enum', () => {
    expect(Object.values(Role).sort()).toEqual(['admin', 'member'])
  })
})
