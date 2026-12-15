import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { NotFoundError } from '../../shared/errors'
import { KudoId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import { member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import type { ReactionRepository } from '../ports/ReactionRepository'
import { allowAllKudos, denyAllKudos } from '../testing/fakes'
import { ToggleReaction } from './ToggleReaction'

const caller = member('u-1')
const at = new Date('2026-12-14T15:00:00Z')
const kudoId = (() => {
  const id = KudoId('k-1')
  if (!id.ok) throw new Error('bad id')
  return id.value
})()

/** Fake with the toggle contract: the same user, kudo and reaction flips between on and off. */
const fakeReactions = () => {
  const active = new Set<string>()
  const calls: unknown[] = []
  const repository: ReactionRepository = {
    toggle: async (k, u, r, when) => {
      calls.push({ k, u, r, when })
      const key = `${k}|${u}|${r}`
      if (active.has(key)) active.delete(key)
      else active.add(key)
      return ok({ active: active.has(key) })
    },
  }
  return { repository, calls }
}

describe('ToggleReaction', () => {
  it('adds the reaction, then removes it when the same emoji is sent again', async () => {
    const { repository, calls } = fakeReactions()
    const useCase = new ToggleReaction(signedInAs(caller), allowAllKudos, repository, new FixedClock(at), new InMemoryAuditLog())

    const first = await useCase.execute({ kudoId, reaction: 'clap' })
    const second = await useCase.execute({ kudoId, reaction: 'clap' })

    expect(first).toEqual({ ok: true, value: { kudoId, reaction: 'clap', active: true } })
    expect(second).toEqual({ ok: true, value: { kudoId, reaction: 'clap', active: false } })
    expect(calls[0]).toEqual({ k: kudoId, u: caller.id, r: 'clap', when: at })
  })

  it('returns Validation for a reaction outside the three', async () => {
    const { repository, calls } = fakeReactions()
    const useCase = new ToggleReaction(signedInAs(caller), allowAllKudos, repository, new FixedClock(at), new InMemoryAuditLog())

    const result = await useCase.execute({ kudoId, reaction: 'thumbs_down' })

    expect(result.ok === false && result.error._tag === 'Validation' && result.error.field).toBe('reaction')
    expect(calls).toHaveLength(0)
  })

  it('returns NotFound from the repository for a missing kudo', async () => {
    const useCase = new ToggleReaction(signedInAs(caller), allowAllKudos, { toggle: async () => err(new NotFoundError('Kudo not found')) }, new FixedClock(at), new InMemoryAuditLog())

    const result = await useCase.execute({ kudoId, reaction: 'heart' })

    expect(result.ok === false && result.error._tag).toBe('NotFound')
  })

  it('returns Unauthorized without a caller or when the policy denies', async () => {
    const { repository, calls } = fakeReactions()

    const anonymous = await new ToggleReaction(nobodySignedIn, allowAllKudos, repository, new FixedClock(at), new InMemoryAuditLog()).execute({ kudoId, reaction: 'clap' })
    const denied = await new ToggleReaction(signedInAs(caller), denyAllKudos, repository, new FixedClock(at), new InMemoryAuditLog()).execute({ kudoId, reaction: 'clap' })

    expect(anonymous.ok === false && anonymous.error._tag).toBe('Unauthorized')
    expect(denied.ok === false && denied.error._tag).toBe('Unauthorized')
    expect(calls).toHaveLength(0)
  })
})
