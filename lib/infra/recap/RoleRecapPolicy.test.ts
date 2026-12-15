import { describe, expect, it } from 'vitest'
import type { RecapAction } from '@/lib/core/recap/ports/RecapPolicy'
import type { Caller } from '@/lib/core/shared/identity'
import { admin, member, testUserId } from '@/lib/core/shared/testing/identity'
import { RoleRecapPolicy } from './RoleRecapPolicy'

const policy = new RoleRecapPolicy()

describe('RoleRecapPolicy', () => {
  it.each([
    ['view', 'admin', true],
    ['view', 'member', true],
    ['generate', 'admin', true],
    ['generate', 'member', true],
    ['regenerate', 'admin', true],
    ['regenerate', 'member', false],
  ] as const)('%s by %s → %s', (action, role, expected) => {
    expect(policy.can(role === 'admin' ? admin() : member(), action)).toBe(expected)
  })

  it('denies a role it does not list', () => {
    const auditor = { id: testUserId('u-auditor'), role: 'auditor' } as unknown as Caller
    for (const action of ['view', 'generate', 'regenerate'] as const) expect(policy.can(auditor, action)).toBe(false)
  })

  it('denies an action it does not list', () => {
    expect(policy.can(admin(), 'delete' as RecapAction)).toBe(false)
  })
})
