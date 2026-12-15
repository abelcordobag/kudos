import { describe, expect, it } from 'vitest'
import { InfrastructureError, NotFoundError } from '../../shared/errors'
import { Role } from '../../shared/identity'
import { UserId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import type { User } from '../domain/user'
import type { UserPolicy } from '../ports/UserPolicy'
import type { UserRepository } from '../ports/UserRepository'
import { adminsOnly } from '../testing/fakes'
import { ListActiveUsers } from './ListActiveUsers'

const id = (raw: string): UserId => {
  const r = UserId(raw)
  if (!r.ok) throw new Error('bad test id')
  return r.value
}

const zoe: User = { id: id('u-zoe'), name: 'Zoe Adams', email: 'zoe@example.com', role: Role.Admin, avatarUrl: null }
const ben: User = { id: id('u-ben'), name: 'Ben Ortiz', email: 'ben@example.com', role: Role.Member, avatarUrl: 'https://img.example.com/ben.png' }

const repository = (listActive: UserRepository['listActive']): UserRepository => ({
  listActive,
  findById: async () => err(new NotFoundError('not used')),
})

describe('ListActiveUsers', () => {
  it('returns only id, name and the policy flag, sorted by name: no email, role or avatar', async () => {
    const useCase = new ListActiveUsers(
      repository(async () => ok([zoe, ben])),
      adminsOnly,
    )

    const result = await useCase.execute()

    expect(result).toEqual({
      ok: true,
      value: [
        { id: ben.id, name: 'Ben Ortiz', canAdminister: false },
        { id: zoe.id, name: 'Zoe Adams', canAdminister: true },
      ],
    })
    if (result.ok) for (const entry of result.value) expect(Object.keys(entry).sort()).toEqual(['canAdminister', 'id', 'name'])
  })

  it('takes canAdminister from the UserPolicy (accessAdmin), not from the role', async () => {
    const asked: string[] = []
    const membersOnly: UserPolicy = {
      can: (caller, action) => {
        asked.push(`${caller.id}:${action}`)
        return caller.role === Role.Member
      },
    }

    const result = await new ListActiveUsers(
      repository(async () => ok([zoe, ben])),
      membersOnly,
    ).execute()

    expect(result.ok && result.value.map((p) => [p.name, p.canAdminister])).toEqual([
      ['Ben Ortiz', true],
      ['Zoe Adams', false],
    ])
    expect(asked.sort()).toEqual(['u-ben:accessAdmin', 'u-zoe:accessAdmin'])
  })

  it('returns an empty list when nobody is active', async () => {
    const result = await new ListActiveUsers(repository(async () => ok([])), adminsOnly).execute()

    expect(result).toEqual({ ok: true, value: [] })
  })

  it('returns the Infrastructure error instead of throwing when the repository fails', async () => {
    const failure = new InfrastructureError('db down')

    const result = await new ListActiveUsers(repository(async () => err(failure)), adminsOnly).execute()

    expect(result).toEqual({ ok: false, error: failure })
  })
})
