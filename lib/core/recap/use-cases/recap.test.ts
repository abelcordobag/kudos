import { describe, expect, it } from 'vitest'
import { ConflictError, InfrastructureError } from '../../shared/errors'
import { RecapMonth } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import { FixedClock } from '../../shared/testing/FixedClock'
import { admin, member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import type { IdentityProvider } from '../../shared/identity'
import { RECAP_COOLDOWN_MS } from '../domain/recap'
import type { RecapPolicy } from '../ports/RecapPolicy'
import { FakeRecapWriter, InMemoryRecapDataSource, InMemoryRecapRepository, allowAllRecaps, recapPolicyAllowing } from '../testing/fakes'
import { recapKudo } from '../testing/kudos'
import { GetRecap } from './GetRecap'
import { RegenerateRecap } from './RegenerateRecap'

const NY = 'America/New_York'
const monthOf = (raw: string) => {
  const m = RecapMonth(raw)
  if (!m.ok) throw new Error(raw)
  return m.value
}
const DEC = monthOf('2026-12')
const NOV = monthOf('2026-11')
const JAN = monthOf('2027-01')
const NOW = new Date('2026-12-15T15:00:00Z')
const caller = admin('u-ava')

const kudos = () => [
  recapKudo('Ana', 'Ben', '2026-12-01T15:00:00Z', { message: 'You saved the release', points: 20, reactions: 3 }),
  recapKudo('Ben', 'Cy', '2026-12-03T15:00:00Z', { message: 'Best demo ever', points: 10 }),
  recapKudo('Cy', 'Ana', '2026-12-10T15:00:00Z', { message: 'Thanks for pairing', points: 15 }),
  recapKudo('Ana', 'Cy', '2026-12-11T15:00:00Z', { message: 'Great onboarding', points: 5 }),
]

const setup = ({ identity = signedInAs(caller) as IdentityProvider, policy = allowAllRecaps as RecapPolicy, configured = true } = {}) => {
  const data = new InMemoryRecapDataSource(kudos())
  const recaps = new InMemoryRecapRepository()
  const writer = new FakeRecapWriter(configured)
  writer.answer = ok({ highlights: ['December was about rescues.', 'Ana helped the most people.'], quotes: ['Thanks for pairing', 'not a real message', 'Best demo ever'] })
  const clock = new FixedClock(NOW)
  const audit = new InMemoryAuditLog()
  const config = { timeZone: NY }
  return {
    data,
    recaps,
    writer,
    clock,
    audit,
    get: new GetRecap(identity, policy, data, recaps, writer, clock, config, audit),
    regenerate: new RegenerateRecap(identity, policy, data, recaps, writer, clock, config, audit),
  }
}

describe('GetRecap', () => {
  it('opens the current month by default and writes, stores and returns the first summary', async () => {
    const s = setup()

    const result = await s.get.execute()

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject({ month: '2026-12', label: 'December 2026', isCurrentMonth: true, previousMonth: '2026-11', nextMonth: null, canRegenerate: true })
    expect(result.value.stats).toMatchObject({ kudos: 4, points: 50, peopleRecognized: 3 })
    expect(result.value.summary).toEqual({
      state: 'ready',
      highlights: ['December was about rescues.', 'Ana helped the most people.'],
      quotes: [
        { text: 'Thanks for pairing', from: 'Cy', to: 'Ana' },
        { text: 'Best demo ever', from: 'Ben', to: 'Cy' },
        { text: 'You saved the release', from: 'Ana', to: 'Ben' },
      ],
      generatedAt: NOW,
    })
    expect(s.writer.prompts).toHaveLength(1)
    expect(s.recaps.recaps.get('2026-12')?.generatedBy).toBe(caller.id)
    expect(s.data.calls).toEqual([{ from: new Date('2026-12-01T05:00:00Z'), to: new Date('2027-01-01T05:00:00Z') }])
    expect(s.audit.entries).toEqual([{ actorId: caller.id, action: 'recap.generate', targetId: '2026-12', outcome: 'ok', at: NOW }])
  })

  it('shows the cached summary on the next view without calling the writer', async () => {
    const s = setup()
    await s.get.execute({ month: DEC })
    s.clock.set(new Date(NOW.getTime() + 60 * 60 * 1000))

    const again = await s.get.execute({ month: DEC })

    expect(s.writer.prompts).toHaveLength(1)
    expect(again.ok && again.value.summary).toMatchObject({ state: 'ready', generatedAt: NOW })
    expect(s.audit.entries).toHaveLength(1)
  })

  it('drops cached quotes whose kudo no longer exists', async () => {
    const s = setup()
    await s.get.execute({ month: DEC })
    s.data.kudos = s.data.kudos.filter((k) => k.message !== 'Best demo ever')

    const again = await s.get.execute({ month: DEC })

    expect(again.ok && again.value.summary.state === 'ready' && again.value.summary.quotes.map((q) => q.text)).toEqual(['Thanks for pairing', 'You saved the release'])
  })

  it('shows an empty month without calling the writer, and offers no regenerate', async () => {
    const s = setup()

    const result = await s.get.execute({ month: NOV })

    expect(result.ok && result.value).toMatchObject({ isCurrentMonth: false, nextMonth: '2026-12', previousMonth: '2026-10', summary: { state: 'emptyMonth' }, canRegenerate: false })
    expect(result.ok && result.value.stats.kudos).toBe(0)
    expect(s.writer.prompts).toHaveLength(0)
    expect(s.audit.entries).toHaveLength(0)
  })

  it('without a writer: live stats, "not generated", no regenerate, no call', async () => {
    const s = setup({ configured: false })

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value).toMatchObject({ summary: { state: 'notGenerated' }, canRegenerate: false })
    expect(result.ok && result.value.stats.kudos).toBe(4)
    expect(s.writer.prompts).toHaveLength(0)
    expect(s.recaps.lastAttempt.size).toBe(0)
  })

  it('without a writer, still shows a summary cached earlier (it survives the demo reset)', async () => {
    const s = setup({ configured: false })
    await s.recaps.save(DEC, { highlights: ['Written while the key was set.'], quotes: [] }, caller.id, new Date('2026-12-14T09:00:00Z'))

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value.summary).toEqual({ state: 'ready', highlights: ['Written while the key was set.'], quotes: [], generatedAt: new Date('2026-12-14T09:00:00Z') })
    expect(result.ok && result.value.canRegenerate).toBe(false)
  })

  it('does not start a summary when the policy does not allow generating, and hides regenerate without that grant', async () => {
    const s = setup({ policy: recapPolicyAllowing('view') })

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value).toMatchObject({ summary: { state: 'notGenerated' }, canRegenerate: false })
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('a member may start the first summary but not regenerate it', async () => {
    const s = setup({ policy: recapPolicyAllowing('view', 'generate'), identity: signedInAs(member('u-leo')) })

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value).toMatchObject({ summary: { state: 'ready' }, canRegenerate: false })
  })

  it('when the writer fails: stats still there, summary unavailable, nothing cached, the attempt audited', async () => {
    const s = setup()
    s.writer.answer = err(new InfrastructureError('provider down'))

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value.summary).toEqual({ state: 'unavailable', retryAt: null })
    expect(result.ok && result.value.stats.kudos).toBe(4)
    expect(s.recaps.recaps.size).toBe(0)
    expect(s.audit.entries.map((e) => e.outcome)).toEqual(['Infrastructure'])
  })

  it('treats a provider refusal (Conflict) like a failure: unavailable, nothing cached', async () => {
    const s = setup()
    s.writer.answer = err(new ConflictError('The provider refused the request'))

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value.summary).toEqual({ state: 'unavailable', retryAt: null })
    expect(s.audit.entries.map((e) => e.outcome)).toEqual(['Conflict'])
  })

  it('treats an empty answer as a failure', async () => {
    const s = setup()
    s.writer.answer = ok({ highlights: ['  ', ''], quotes: ['Best demo ever'] })

    const result = await s.get.execute({ month: DEC })
    s.clock.set(new Date(NOW.getTime() + RECAP_COOLDOWN_MS))
    const again = await s.regenerate.execute({ month: DEC })
    expect(again.ok === false && again.error._tag === 'Infrastructure' && again.error.message).toBe('The writer returned an empty summary')

    expect(result.ok && result.value.summary).toEqual({ state: 'unavailable', retryAt: null })
    expect(s.recaps.recaps.size).toBe(0)
  })

  it('after a failure, a view within 10 minutes does not call the writer again and says when it can', async () => {
    const s = setup()
    s.writer.answer = err(new InfrastructureError('provider down'))
    await s.get.execute({ month: DEC })
    s.clock.set(new Date(NOW.getTime() + 9 * 60 * 1000))

    const soon = await s.get.execute({ month: DEC })

    expect(s.writer.prompts).toHaveLength(1)
    expect(soon.ok && soon.value.summary).toEqual({ state: 'unavailable', retryAt: new Date(NOW.getTime() + RECAP_COOLDOWN_MS) })
    expect(s.audit.entries.map((e) => e.outcome)).toEqual(['Infrastructure', 'Cooldown'])

    s.writer.answer = ok({ highlights: ['Back.'], quotes: [] })
    s.clock.set(new Date(NOW.getTime() + RECAP_COOLDOWN_MS))
    const later = await s.get.execute({ month: DEC })
    expect(s.writer.prompts).toHaveLength(2)
    expect(later.ok && later.value.summary.state).toBe('ready')
  })

  it('shows the page even when the cache cannot be read, without calling the writer', async () => {
    const s = setup()
    s.recaps.failingFind = true

    const result = await s.get.execute({ month: DEC })

    expect(result.ok && result.value.summary).toEqual({ state: 'unavailable', retryAt: null })
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('refuses a future month, an anonymous caller and a caller the policy does not let view, before reading', async () => {
    const future = setup()
    const anonymous = setup({ identity: nobodySignedIn })
    const denied = setup({ policy: recapPolicyAllowing() })

    const f = await future.get.execute({ month: JAN })
    const a = await anonymous.get.execute({ month: DEC })
    const d = await denied.get.execute({ month: DEC })

    expect(f.ok === false && f.error._tag === 'Validation' && [f.error.message, f.error.field]).toEqual(['That month has not started yet', 'month'])
    expect(a.ok === false && a.error._tag).toBe('Unauthorized')
    expect(d.ok === false && d.error._tag === 'Unauthorized' && d.error.message).toBe('Not allowed to see the recap')
    expect(future.data.calls.length + anonymous.data.calls.length + denied.data.calls.length).toBe(0)
  })

  it('returns Infrastructure when the kudos cannot be read', async () => {
    const s = setup()
    s.data.failing = true

    const result = await s.get.execute({ month: DEC })

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
    expect(s.writer.prompts).toHaveLength(0)
  })
})

describe('RegenerateRecap', () => {
  it('replaces the summary and its generated-at time once the cooldown has passed, and audits it', async () => {
    const s = setup()
    await s.get.execute({ month: DEC })
    const later = new Date(NOW.getTime() + RECAP_COOLDOWN_MS + 1000)
    s.clock.set(later)
    s.writer.answer = ok({ highlights: ['A second take.'], quotes: [] })

    const result = await s.regenerate.execute({ month: DEC })

    expect(result.ok && result.value).toMatchObject({ month: '2026-12', generatedAt: later, summary: { highlights: ['A second take.'] } })
    expect(s.recaps.recaps.get('2026-12')?.summary.highlights).toEqual(['A second take.'])
    expect(s.writer.prompts).toHaveLength(2)
    expect(s.audit.entries.at(-1)).toEqual({ actorId: caller.id, action: 'recap.regenerate', targetId: '2026-12', outcome: 'ok', at: later })
  })

  it('refuses within 10 minutes of the last call, with the time it can run, and keeps the old summary', async () => {
    const s = setup()
    await s.get.execute({ month: DEC })
    s.clock.set(new Date(NOW.getTime() + RECAP_COOLDOWN_MS - 1))

    const result = await s.regenerate.execute({ month: DEC })

    expect(result.ok === false && result.error._tag === 'Cooldown' && result.error.message).toBe('The summary was written a few minutes ago. Try again later.')
    expect(result.ok === false && result.error._tag === 'Cooldown' && result.error.retryAt).toEqual(new Date(NOW.getTime() + RECAP_COOLDOWN_MS))
    expect(s.writer.prompts).toHaveLength(1)
    expect(s.recaps.recaps.get('2026-12')?.generatedAt).toEqual(NOW)
    expect(s.audit.entries.at(-1)?.outcome).toBe('Cooldown')
  })

  it('counts the cooldown per month', async () => {
    const s = setup()
    s.data.kudos.push(recapKudo('Ana', 'Ben', '2026-11-20T15:00:00Z', { message: 'November thanks' }))
    await s.regenerate.execute({ month: DEC })

    const november = await s.regenerate.execute({ month: NOV })

    expect(november.ok).toBe(true)
    expect(s.writer.prompts).toHaveLength(2)
  })

  it('returns Infrastructure when the writer fails, and the failed call starts the cooldown', async () => {
    const s = setup()
    s.writer.answer = err(new InfrastructureError('provider down'))

    const first = await s.regenerate.execute({ month: DEC })
    const second = await s.regenerate.execute({ month: DEC })

    expect(first.ok === false && first.error._tag).toBe('Infrastructure')
    expect(second.ok === false && second.error._tag).toBe('Cooldown')
    expect(s.writer.prompts).toHaveLength(1)
  })

  it('refuses a month that has not started even when it has kudos, before reading them', async () => {
    const s = setup()
    s.data.kudos.push(recapKudo('Ana', 'Ben', '2027-01-02T15:00:00Z'))

    const result = await s.regenerate.execute({ month: JAN })

    expect(result.ok === false && result.error._tag === 'Validation' && [result.error.message, result.error.field]).toEqual(['That month has not started yet', 'month'])
    expect(s.data.calls).toHaveLength(0)
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('returns Infrastructure and calls no writer when the slot cannot be claimed', async () => {
    const s = setup()
    s.recaps.failingClaim = true

    const result = await s.regenerate.execute({ month: DEC })

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
    expect(s.writer.prompts).toHaveLength(0)
  })

  it('refuses without a writer (Conflict), for a month without kudos or in the future (Validation), with no call', async () => {
    const none = setup({ configured: false })
    const s = setup()

    const n = await none.regenerate.execute({ month: DEC })
    const empty = await s.regenerate.execute({ month: NOV })
    const future = await s.regenerate.execute({ month: JAN })

    expect(n.ok === false && n.error._tag === 'Conflict' && n.error.message).toBe('No summary writer is configured')
    expect(empty.ok === false && empty.error._tag === 'Validation' && [empty.error.message, empty.error.field]).toEqual(['There are no kudos in this month to summarize', 'month'])
    expect(future.ok === false && future.error._tag).toBe('Validation')
    expect(none.writer.prompts.length + s.writer.prompts.length).toBe(0)
    expect(none.recaps.lastAttempt.size + s.recaps.lastAttempt.size).toBe(0)
    expect(none.audit.entries.map((e) => e.outcome)).toEqual(['Conflict'])
  })

  it('refuses a caller the policy does not let regenerate, and an anonymous one, before anything else', async () => {
    const memberOnly = setup({ identity: signedInAs(member('u-leo')), policy: recapPolicyAllowing('view', 'generate') })
    const anonymous = setup({ identity: nobodySignedIn })

    const m = await memberOnly.regenerate.execute({ month: DEC })
    const a = await anonymous.regenerate.execute({ month: DEC })

    expect(m.ok === false && m.error._tag === 'Unauthorized' && m.error.message).toBe('Only an admin can regenerate the summary')
    expect(a.ok === false && a.error._tag).toBe('Unauthorized')
    expect(memberOnly.data.calls.length + anonymous.data.calls.length).toBe(0)
    expect(memberOnly.audit.entries).toEqual([{ actorId: member('u-leo').id, action: 'recap.regenerate', targetId: '2026-12', outcome: 'Unauthorized', at: NOW }])
    expect(anonymous.audit.entries[0]?.actorId).toBeNull()
  })

  it('returns Infrastructure when the kudos cannot be read', async () => {
    const s = setup()
    s.data.failing = true
    const result = await s.regenerate.execute({ month: DEC })
    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
