import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import type { Caller } from '../../shared/identity'
import { err } from '../../shared/result'
import { member, nobodySignedIn, signedInAs, testUserId } from '../../shared/testing/identity'
import { InMemoryUserRepository } from '../../user/testing/InMemoryUserRepository'
import { allowAllKudos, denyAllKudos } from '../testing/fakes'
import { ListKudoRecipients } from './ListKudoRecipients'

const me = member('u-me')
const people = () =>
  new InMemoryUserRepository()
    .add(me.id, 'Me Myself')
    .add(testUserId('u-zoe'), 'Zoe')
    .add(testUserId('u-ana'), 'Ana')
    .add(testUserId('u-gone'), 'Gone')
    .softDelete(testUserId('u-gone'))

describe('ListKudoRecipients', () => {
  it('lists active people other than the caller, by name, with public fields only', async () => {
    const result = await new ListKudoRecipients(signedInAs(me), allowAllKudos, people()).execute()

    expect(result).toEqual({
      ok: true,
      value: [
        { id: 'u-ana', name: 'Ana', avatarUrl: null },
        { id: 'u-zoe', name: 'Zoe', avatarUrl: null },
      ],
    })
  })

  it('asks the policy for the give action', async () => {
    const asked: [Caller, string][] = []
    await new ListKudoRecipients(signedInAs(me), { can: (c, a) => (asked.push([c, a]), true) }, people()).execute()

    expect(asked).toEqual([[me, 'give']])
  })

  it('returns Unauthorized when nobody is signed in or the policy denies, without reading people', async () => {
    let read = false
    const spy = { ...people(), listActive: async () => ((read = true), people().listActive()), findById: people().findById }

    const nobody = await new ListKudoRecipients(nobodySignedIn, allowAllKudos, spy).execute()
    const denied = await new ListKudoRecipients(signedInAs(me), denyAllKudos, spy).execute()

    expect(nobody.ok === false && nobody.error._tag).toBe('Unauthorized')
    expect(denied.ok === false && denied.error._tag).toBe('Unauthorized')
    expect(read).toBe(false)
  })

  it('passes an Infrastructure error through', async () => {
    const broken = { listActive: async () => err(new InfrastructureError('down')), findById: people().findById }

    const result = await new ListKudoRecipients(signedInAs(me), allowAllKudos, broken).execute()

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
