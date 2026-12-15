// The session handlers called with real use-cases and fake ports, including
// input a browser would never send.
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { err } from '@/lib/core/shared/result'
import { admin, member, nobodySignedIn, signedInAs } from '@/lib/core/shared/testing/identity'
import { InMemoryUserRepository } from '@/lib/core/user/testing/InMemoryUserRepository'
import { adminsOnly, InMemorySessionStore } from '@/lib/core/user/testing/fakes'
import { CanAccessAdmin } from '@/lib/core/user/use-cases/CanAccessAdmin'
import { GetCurrentUser } from '@/lib/core/user/use-cases/GetCurrentUser'
import { LogIn } from '@/lib/core/user/use-cases/LogIn'
import { LogOut } from '@/lib/core/user/use-cases/LogOut'
import { handleAdminAccess, handleLogIn, handleLogOut, toShellState } from './session'

const ana = member('u-ana')
const boss = admin('u-boss')
const users = () => new InMemoryUserRepository().add(ana.id, 'Ana').add(boss.id, 'Boss', boss.role)

describe('logIn action', () => {
  it('starts the session of the chosen active user', async () => {
    const session = new InMemorySessionStore()

    const result = await handleLogIn(new LogIn(users(), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))), { userId: 'u-ana' })

    expect(result).toEqual({ ok: true, data: null })
    expect(session.current).toBe(ana.id)
  })

  it.each([
    ['a soft-deleted user', users().softDelete(ana.id), { userId: 'u-ana' }, 'userId'],
    ['an unknown user', users(), { userId: 'u-nobody' }, 'userId'],
    ['an empty id', users(), { userId: '' }, 'userId'],
    ['no id (a form without the button value)', users(), { userId: null }, 'userId'],
    ['an extra role', users(), { userId: 'u-ana', role: 'admin' }, 'role'],
  ])('rejects %s and starts no session', async (_label, repository, input, field) => {
    const session = new InMemorySessionStore()

    const result = await handleLogIn(new LogIn(repository, session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))), input)

    expect(result.ok === false && result.error).toMatchObject({ tag: 'Validation', field })
    expect(session.current).toBeNull()
  })

  it('shows a generic message when the session cannot be written', async () => {
    const session = Object.assign(new InMemorySessionStore(), { failing: true })

    const result = await handleLogIn(new LogIn(users(), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))), { userId: 'u-ana' })

    expect(result).toEqual({ ok: false, error: { tag: 'Infrastructure', message: 'Something went wrong. Please try again.' } })
  })
})

describe('logOut action', () => {
  it('ends the session', async () => {
    const session = new InMemorySessionStore()
    session.current = ana.id

    expect(await handleLogOut(new LogOut(nobodySignedIn, session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))))).toEqual({ ok: true, data: null })
    expect(session.current).toBeNull()
  })
})

describe('shell state', () => {
  const state = async (identity = signedInAs(ana)) => toShellState(await new GetCurrentUser(identity, adminsOnly, users()).execute())

  it('renders the signed-in user, with the Admin link only for admins', async () => {
    expect(await state()).toEqual({ kind: 'signedIn', user: { id: 'u-ana', name: 'Ana', avatarUrl: null, canAccessAdmin: false } })
    expect(await state(signedInAs(boss))).toMatchObject({ user: { canAccessAdmin: true } })
  })

  it('sends a visitor without a valid session to the login', async () => {
    expect(await state(nobodySignedIn)).toEqual({ kind: 'signedOut' })
  })

  it('shows a failure, not the login, when identity cannot be resolved', async () => {
    expect(await state({ current: async () => err(new InfrastructureError('db down')) })).toEqual({ kind: 'failed' })
  })
})

describe('admin page access', () => {
  it('is allowed for an admin and not authorized for a member or nobody', async () => {
    expect(await handleAdminAccess(new CanAccessAdmin(signedInAs(boss), adminsOnly))).toBe('allowed')
    expect(await handleAdminAccess(new CanAccessAdmin(signedInAs(ana), adminsOnly))).toBe('notAuthorized')
    expect(await handleAdminAccess(new CanAccessAdmin(nobodySignedIn, adminsOnly))).toBe('notAuthorized')
  })

  it('fails without showing the page when identity cannot be resolved', async () => {
    expect(await handleAdminAccess(new CanAccessAdmin({ current: async () => err(new InfrastructureError('x')) }, adminsOnly))).toBe('failed')
  })
})

