import { describe, expect, it } from 'vitest'
import { type Caller, Role } from '@/lib/core/shared/identity'
import type { UserAction } from '@/lib/core/user/ports/UserPolicy'
import { testUserId } from '@/lib/core/shared/testing/identity'
import { RoleUserPolicy } from './RoleUserPolicy'

const as = (role: string): Caller => ({ id: testUserId('u-1'), role: role as Role })
const policy = new RoleUserPolicy()

describe('RoleUserPolicy', () => {
  it.each([
    [Role.Admin, 'accessAdmin', true],
    [Role.Member, 'accessAdmin', false],
  ] as const)('%s → %s: %s', (role, action, expected) => {
    expect(policy.can(as(role), action)).toBe(expected)
  })

  it('denies a role it does not list', () => {
    expect(policy.can(as('owner'), 'accessAdmin')).toBe(false)
  })

  it('denies an action it does not know, even to an admin', () => {
    expect(policy.can(as(Role.Admin), 'deleteEverything' as UserAction)).toBe(false)
  })
})
