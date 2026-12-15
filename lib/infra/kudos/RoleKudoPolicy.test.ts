import { describe, expect, it } from 'vitest'
import type { KudoAction } from '@/lib/core/kudos/ports/KudoPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleKudoPolicy } from './RoleKudoPolicy'

const policy = new RoleKudoPolicy()

describe('RoleKudoPolicy', () => {
  it.each([
    ['give', 'admin', true],
    ['give', 'member', true],
    ['list', 'admin', true],
    ['list', 'member', true],
    ['react', 'admin', true],
    ['react', 'member', true],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    const caller = role === 'admin' ? admin() : member()
    expect(policy.can(caller, action)).toBe(expected)
  })

  it('denies a role it does not list (a role added later gets nothing by default)', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    expect(policy.can(auditor, 'give')).toBe(false)
    expect(policy.can(auditor, 'list')).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'delete' as KudoAction)).toBe(false)
  })

  it('covers every role in the Role enum', () => {
    expect(Object.values(Role).sort()).toEqual(['admin', 'member'])
  })
})
