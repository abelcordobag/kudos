import { describe, expect, it } from 'vitest'
import { InMemoryAllowanceSettingRepository } from '../../allowance/testing/InMemoryAllowanceSettingRepository'
import { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { KudoId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { member, nobodySignedIn, signedInAs, testUserId } from '../../shared/testing/identity'
import { InMemoryUserRepository } from '../../user/testing/InMemoryUserRepository'
import { InMemoryKudoRepository } from '../testing/InMemoryKudoRepository'
import { allowAllKudos, denyAllKudos } from '../testing/fakes'
import { GiveKudo, type GiveKudoInput } from './GiveKudo'
import { ToggleReaction } from './ToggleReaction'

const at = new Date('2026-12-14T15:00:00Z')
const sender = member('u-sender')
const receiverId = testUserId('u-receiver')
const kudoId = (() => {
  const id = KudoId('k-1')
  if (!id.ok) throw new Error('bad id')
  return id.value
})()

const give = (identity: IdentityProvider = signedInAs(sender), policy = allowAllKudos) => {
  const audit = new InMemoryAuditLog()
  const users = new InMemoryUserRepository().add(sender.id).add(receiverId)
  const useCase = new GiveKudo(identity, policy, users, new InMemoryKudoRepository(), new InMemoryAllowanceSettingRepository(100), new FixedClock(at), { timeZone: 'America/New_York' }, audit)
  return { useCase, audit }
}
const input = (over: Partial<GiveKudoInput> = {}): GiveKudoInput => ({ receiverId, points: 10, message: 'A secret message', category: 'great_teamwork', ...over })

describe('GiveKudo audit', () => {
  it('records a given kudo with actor, action, kudo id, outcome and time, and never the message', async () => {
    const { useCase, audit } = give()

    const result = await useCase.execute(input())

    expect(audit.entries).toEqual([{ actorId: sender.id, action: 'kudo.give', targetId: result.ok && result.value.id, outcome: 'ok', at }])
    expect(JSON.stringify(audit.entries)).not.toContain('A secret message')
  })

  it.each([
    ['a self-kudo', give(), input({ receiverId: sender.id }), sender.id, 'SelfKudo'],
    ['invalid points', give(), input({ points: 60 }), sender.id, 'Validation'],
    ['a denied caller', give(signedInAs(sender), denyAllKudos), input(), sender.id, 'Unauthorized'],
    ['nobody signed in', give(nobodySignedIn), input(), null, 'Unauthorized'],
  ])('records the rejected attempt: %s', async (_label, { useCase, audit }, attempt, actorId, outcome) => {
    await useCase.execute(attempt)

    expect(audit.entries).toEqual([{ actorId, action: 'kudo.give', targetId: attempt.receiverId, outcome, at }])
  })
})

describe('ToggleReaction audit', () => {
  it('records the reaction with the kudo id, and rejections too', async () => {
    const audit = new InMemoryAuditLog()
    const repository = { toggle: async () => ok({ active: true }) }

    await new ToggleReaction(signedInAs(sender), allowAllKudos, repository, new FixedClock(at), audit).execute({ kudoId, reaction: 'clap' })
    await new ToggleReaction(signedInAs(sender), allowAllKudos, repository, new FixedClock(at), audit).execute({ kudoId, reaction: 'poop' })
    await new ToggleReaction(
      signedInAs(sender),
      allowAllKudos,
      { toggle: async () => err(new InfrastructureError('down')) },
      new FixedClock(at),
      audit,
    ).execute({ kudoId, reaction: 'heart' })

    expect(audit.entries.map((e) => [e.actorId, e.action, e.targetId, e.outcome])).toEqual([
      [sender.id, 'kudo.react', 'k-1', 'ok'],
      [sender.id, 'kudo.react', 'k-1', 'Validation'],
      [sender.id, 'kudo.react', 'k-1', 'Infrastructure'],
    ])
  })
})
