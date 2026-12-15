import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import type { Caller, IdentityProvider } from '../../shared/identity'
import { err } from '../../shared/result'
import { admin, member, nobodySignedIn, signedInAs, testUserId } from '../../shared/testing/identity'
import { InMemoryUserRepository } from '../testing/InMemoryUserRepository'
import { adminsOnly, InMemorySessionStore } from '../testing/fakes'
import { CanAccessAdmin } from './CanAccessAdmin'
import { GetCurrentUser } from './GetCurrentUser'
import { LogIn } from './LogIn'
import { LogOut } from './LogOut'

const ana = member('u-ana')
const boss = admin('u-boss')
const users = () => new InMemoryUserRepository().add(ana.id, 'Ana').add(boss.id, 'Boss', boss.role)
const identityDown: IdentityProvider = { current: async () => err(new InfrastructureError('db down')) }

describe('GetCurrentUser', () => {
  const run = (identity: IdentityProvider, repository = users()) => new GetCurrentUser(identity, adminsOnly, repository).execute()

  it('returns the public profile of the caller, without role or email', async () => {
    expect(await run(signedInAs(ana))).toEqual({
      ok: true,
      value: { id: ana.id, name: 'Ana', avatarUrl: null, canAccessAdmin: false },
    })
  })

  it('says whether the policy grants admin access', async () => {
    const result = await run(signedInAs(boss))

    expect(result.ok && result.value.canAccessAdmin).toBe(true)
  })

  it('asks the policy with the caller and the accessAdmin action', async () => {
    const asked: [Caller, string][] = []
    await new GetCurrentUser(signedInAs(ana), { can: (c, a) => (asked.push([c, a]), false) }, users()).execute()

    expect(asked).toEqual([[ana, 'accessAdmin']])
  })

  it('returns Unauthorized when nobody is signed in', async () => {
    const result = await run(nobodySignedIn)

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
  })

  it('returns Unauthorized when the caller was deleted after the identity check', async () => {
    const result = await run(signedInAs(ana), users().softDelete(ana.id))

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
  })

  it('passes an Infrastructure error through', async () => {
    const result = await run(identityDown)

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})

describe('CanAccessAdmin', () => {
  it('allows an admin', async () => {
    expect(await new CanAccessAdmin(signedInAs(boss), adminsOnly).execute()).toEqual({ ok: true, value: undefined })
  })

  it('returns Unauthorized for a member', async () => {
    const result = await new CanAccessAdmin(signedInAs(ana), adminsOnly).execute()

    expect(result.ok === false && result.error).toMatchObject({ _tag: 'Unauthorized', message: 'Not authorized' })
  })

  it('returns Unauthorized when nobody is signed in, without asking the policy', async () => {
    let asked = false
    const result = await new CanAccessAdmin(nobodySignedIn, { can: () => (asked = true) }).execute()

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(asked).toBe(false)
  })
})

describe('LogIn', () => {
  it('starts a session as the chosen active user', async () => {
    const session = new InMemorySessionStore()

    const result = await new LogIn(users(), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))).execute({ userId: ana.id })

    expect(result.ok).toBe(true)
    expect(session.current).toBe(ana.id)
  })

  it('returns NotFound and starts no session for a soft-deleted or unknown user', async () => {
    const session = new InMemorySessionStore()

    const deleted = await new LogIn(users().softDelete(ana.id), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))).execute({ userId: ana.id })
    const unknown = await new LogIn(users(), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))).execute({ userId: testUserId('u-nobody') })

    expect(deleted.ok === false && deleted.error._tag).toBe('NotFound')
    expect(unknown.ok === false && unknown.error._tag).toBe('NotFound')
    expect(session.current).toBeNull()
  })

  it('passes a session store failure through', async () => {
    const session = Object.assign(new InMemorySessionStore(), { failing: true })

    const result = await new LogIn(users(), session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))).execute({ userId: ana.id })

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})

describe('LogOut', () => {
  it('ends the session', async () => {
    const session = new InMemorySessionStore()
    session.current = ana.id

    expect((await new LogOut(nobodySignedIn, session, new InMemoryAuditLog(), new FixedClock(new Date('2026-12-14T15:00:00Z'))).execute()).ok).toBe(true)
    expect(session.current).toBeNull()
  })
})

describe('session audit', () => {
  const at = new Date('2026-12-14T15:00:00Z')

  it('records a login as the chosen user, and a refused one without an actor', async () => {
    const audit = new InMemoryAuditLog()

    await new LogIn(users(), new InMemorySessionStore(), audit, new FixedClock(at)).execute({ userId: ana.id })
    await new LogIn(users().softDelete(boss.id), new InMemorySessionStore(), audit, new FixedClock(at)).execute({ userId: boss.id })

    expect(audit.entries).toEqual([
      { actorId: ana.id, action: 'session.login', targetId: ana.id, outcome: 'ok', at },
      { actorId: null, action: 'session.login', targetId: boss.id, outcome: 'NotFound', at },
    ])
  })

  it('logs out the caller and records who left', async () => {
    const audit = new InMemoryAuditLog()
    const session = new InMemorySessionStore()
    session.current = ana.id

    await new LogOut(signedInAs(ana), session, audit, new FixedClock(at)).execute()

    expect(session.current).toBeNull()
    expect(audit.entries).toEqual([{ actorId: ana.id, action: 'session.logout', targetId: ana.id, outcome: 'ok', at }])
  })

  it('never fails because the session is already invalid: clears it and records no actor', async () => {
    const audit = new InMemoryAuditLog()
    const session = new InMemorySessionStore()
    session.current = ana.id

    const result = await new LogOut(nobodySignedIn, session, audit, new FixedClock(at)).execute()
    const broken = await new LogOut(identityDown, session, audit, new FixedClock(at)).execute()

    expect(result.ok && broken.ok).toBe(true)
    expect(session.current).toBeNull()
    expect(audit.entries.map((e) => e.actorId)).toEqual([null, null])
  })
})
