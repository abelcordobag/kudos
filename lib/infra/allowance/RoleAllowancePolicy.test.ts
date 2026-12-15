import { describe, expect, it } from 'vitest'
import type { AllowanceAction } from '@/lib/core/allowance/ports/AllowancePolicy'
import type { Caller } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleAllowancePolicy } from './RoleAllowancePolicy'

const policy = new RoleAllowancePolicy()

describe('RoleAllowancePolicy', () => {
  it.each([
    ['read', 'admin', true],
    ['read', 'member', true],
    ['set', 'admin', true],
    ['set', 'member', false],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    const caller = role === 'admin' ? admin() : member()
    expect(policy.can(caller, action)).toBe(expected)
  })

  it('denies a role it does not list', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    expect(policy.can(auditor, 'read')).toBe(false)
    expect(policy.can(auditor, 'set')).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'reset' as AllowanceAction)).toBe(false)
  })
})
